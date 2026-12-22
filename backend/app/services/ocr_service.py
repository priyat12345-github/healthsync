import io
import os
import re
import json
import logging
import subprocess
import tempfile
from typing import Optional
from pypdf import PdfReader

logger = logging.getLogger("healthsync.ocr")

class OCRServiceError(Exception):
    """Raised when file extraction or OCR processing fails."""
    pass

class OCRService:
    def __init__(self):
        # Locate project root where node_modules/tesseract.js is installed
        self.project_root = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))

    def extract_text_from_file(self, file_bytes: bytes, filename: str) -> str:
        """
        Extracts readable text from PDF or Image medical reports.
        Never returns hard-coded medical values.
        """
        if not file_bytes:
            raise OCRServiceError("Uploaded file is empty.")

        ext = ("." + filename.split(".")[-1].lower()) if "." in filename else ""

        if ext == ".pdf":
            return self._extract_from_pdf(file_bytes)
        elif ext in [".png", ".jpg", ".jpeg"]:
            return self._extract_from_image(file_bytes, ext)
        elif ext == ".txt":
            try:
                return file_bytes.decode("utf-8", errors="ignore").strip()
            except Exception as e:
                raise OCRServiceError(f"Unable to read text file: {e}")
        else:
            raise OCRServiceError(f"Unsupported format '{ext}'. Supported formats: PDF, PNG, JPG, JPEG.")

    def _extract_from_pdf(self, file_bytes: bytes) -> str:
        """
        Attempts direct digital text extraction via PyPDF.
        If pages contain embedded scanned images and little/no text, runs OCR on the images.
        """
        try:
            reader = PdfReader(io.BytesIO(file_bytes))
            text_parts = []
            image_parts = []

            for idx, page in enumerate(reader.pages):
                page_text = page.extract_text()
                if page_text and len(page_text.strip()) > 5:
                    text_parts.append(page_text.strip())
                else:
                    # Page might be a scanned image
                    try:
                        for img_file in page.images:
                            image_parts.append(img_file.data)
                    except Exception:
                        pass

            combined_digital_text = "\n\n".join(text_parts).strip()
            if combined_digital_text and len(combined_digital_text) > 10:
                logger.info("Successfully extracted digital text from PDF via PyPDF.")
                return combined_digital_text

            # If digital text is missing or minimal, run OCR on embedded page images
            if image_parts:
                logger.info(f"PDF appears scanned. Running OCR on {len(image_parts)} embedded page image(s).")
                ocr_texts = []
                for img_data in image_parts:
                    t = self._run_image_ocr(img_data, ".png")
                    if t:
                        ocr_texts.append(t)
                combined_ocr = "\n\n".join(ocr_texts).strip()
                if combined_ocr:
                    return combined_ocr

            # If still minimal text, return whatever text was extracted or error
            if combined_digital_text:
                return combined_digital_text

            raise OCRServiceError("The PDF report does not contain readable text or scanned content. Please upload a clear image or digital PDF.")

        except OCRServiceError:
            raise
        except Exception as e:
            logger.error(f"PDF extraction error: {e}")
            raise OCRServiceError("Unable to process this PDF report. Please ensure the document is not password-protected.")

    def _extract_from_image(self, file_bytes: bytes, ext: str) -> str:
        """
        Runs OCR on an uploaded image file (.png, .jpg, .jpeg).
        """
        return self._run_image_ocr(file_bytes, ext)

    def _run_image_ocr(self, img_bytes: bytes, ext: str) -> str:
        """
        Runs OCR on image bytes using tesseract.js / pytesseract.
        """
        # First try pytesseract if local tesseract binary is on PATH
        try:
            import pytesseract
            from PIL import Image
            image = Image.open(io.BytesIO(img_bytes))
            text = pytesseract.image_to_string(image)
            if text and len(text.strip()) > 20:
                return text.strip()
        except Exception:
            pass

        # Use Node.js Tesseract.js runner
        temp_file = None
        try:
            suffix = ext if ext else ".png"
            with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as f:
                f.write(img_bytes)
                temp_file = f.name

            # Run tesseract.js script via node
            node_script = (
                "const Tesseract = require('tesseract.js');\n"
                "const fs = require('fs');\n"
                "const imgPath = process.argv[1];\n"
                "Tesseract.recognize(imgPath, 'eng')\n"
                "  .then(({ data: { text } }) => {\n"
                "    process.stdout.write(text);\n"
                "    process.exit(0);\n"
                "  })\n"
                "  .catch((err) => {\n"
                "    process.stderr.write(err.message);\n"
                "    process.exit(1);\n"
                "  });\n"
            )

            result = subprocess.run(
                ["node", "-e", node_script, temp_file],
                cwd=self.project_root,
                capture_output=True,
                text=True,
                timeout=45
            )

            if result.returncode == 0:
                text = result.stdout.strip()
                if text:
                    return text
            else:
                logger.warning(f"Tesseract.js exited with {result.returncode}: {result.stderr}")

        except Exception as e:
            logger.warning(f"Node OCR error: {e}")
        finally:
            if temp_file and os.path.exists(temp_file):
                try:
                    os.remove(temp_file)
                except Exception:
                    pass

        raise OCRServiceError("The report could not be read clearly. Please upload a clearer image or PDF.")

ocr_service = OCRService()

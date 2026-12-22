import re
import logging
from typing import List, Dict, Any, Optional

logger = logging.getLogger("healthsync.parser")

class ReportParser:
    """
    Parses OCR-extracted medical report text to identify:
    - test_name
    - value
    - unit
    - reference_range
    - reference_range_source ('report' | 'medical_knowledge' | 'not_available')
    - status ('Low' | 'Normal' | 'High' | 'Unknown')
    - severity ('Low' | 'Moderate' | 'High' | 'Unknown')

    Handles:
    - Case A: Report provides reference range -> uses report's range, source = 'report', status = Low/Normal/High.
    - Case B: Report does not provide range, but general medical reference is available ->
              uses general reference range, source = 'medical_knowledge', compares numerically -> status = Low/Normal/High.
    - Case C: No report range and no reliable general range -> reference_range = None,
              source = 'not_available', status = 'Unknown', severity = 'Unknown'.
    """

    KNOWN_TESTS = [
        {"name": "Hemoglobin", "aliases": [r"\bhemoglobin\b", r"\bhgb\b", r"\bhb\b"], "default_unit": "g/dL", "general_range": "12.0 - 16.0"},
        {"name": "White Blood Cells (WBC)", "aliases": [r"\bwhite blood cells?\b", r"\bwbc count\b", r"\bwbc\b", r"\bleukocytes?\b", r"\btotal wbc\b"], "default_unit": "/µL", "general_range": "4000 - 11000"},
        {"name": "Platelets", "aliases": [r"\bplatelet count\b", r"\bplatelets?\b", r"\bplt\b"], "default_unit": "/µL", "general_range": "150000 - 450000", "general_range_lakh": "1.5 - 4.5"},
        {"name": "Red Blood Cells (RBC)", "aliases": [r"\brbc count\b", r"\bred blood cells?\b", r"\brbc\b", r"\berythrocytes?\b"], "default_unit": "mil/µL", "general_range": "3.8 - 5.2"},
        {"name": "Hematocrit (PCV)", "aliases": [r"\bhematocrit\b", r"\bpcv\b", r"\bhct\b"], "default_unit": "%", "general_range": "36.0 - 46.0"},
        {"name": "MCV", "aliases": [r"\bmcv\b", r"\bmean corpuscular volume\b"], "default_unit": "fL", "general_range": "80 - 100"},
        {"name": "MCH", "aliases": [r"\bmch\b", r"\bmean corpuscular hemoglobin\b"], "default_unit": "pg", "general_range": "27.0 - 33.0"},
        {"name": "MCHC", "aliases": [r"\bmchc\b"], "default_unit": "g/dL", "general_range": "32.0 - 36.0"},
        {"name": "RDW", "aliases": [r"\brdw\b", r"\bred cell distribution width\b"], "default_unit": "%", "general_range": "11.5 - 14.5"},
        {"name": "ESR (Sedimentation Rate)", "aliases": [r"\besr\b", r"\bsedimentation rate\b"], "default_unit": "mm/hr", "general_range": "0 - 20"},
        {"name": "Neutrophils", "aliases": [r"\bneutrophils?\b"], "default_unit": "%", "general_range": "40 - 70"},
        {"name": "Lymphocytes", "aliases": [r"\blymphocytes?\b"], "default_unit": "%", "general_range": "20 - 40"},
        {"name": "Monocytes", "aliases": [r"\bmonocytes?\b"], "default_unit": "%", "general_range": "2 - 8"},
        {"name": "Eosinophils", "aliases": [r"\beosinophils?\b"], "default_unit": "%", "general_range": "1 - 4"},
        {"name": "Basophils", "aliases": [r"\bbasophils?\b"], "default_unit": "%", "general_range": "0.5 - 1"},
        {"name": "Fasting Blood Glucose", "aliases": [r"\bfasting blood sugar\b", r"\bfasting blood glucose\b", r"\bfasting glucose\b", r"\bfbs\b", r"\bglucose fasting\b", r"\bblood sugar\b"], "default_unit": "mg/dL", "general_range": "70 - 99"},
        {"name": "HbA1c", "aliases": [r"\bhba1c\b", r"\bglycated hemoglobin\b"], "default_unit": "%", "general_range": "4.0 - 5.6"},
        {"name": "Serum Creatinine", "aliases": [r"\bserum creatinine\b", r"\bcreatinine\b"], "default_unit": "mg/dL", "general_range": "0.6 - 1.2"},
        {"name": "Blood Urea Nitrogen (BUN)", "aliases": [r"\bblood urea nitrogen\b", r"\bbun\b", r"\burea\b"], "default_unit": "mg/dL", "general_range": "7 - 20"},
        {"name": "Total Cholesterol", "aliases": [r"\btotal cholesterol\b", r"\bcholesterol total\b", r"\bcholesterol\b"], "default_unit": "mg/dL", "general_range": "< 200"},
        {"name": "HDL Cholesterol", "aliases": [r"\bhdl cholesterol\b", r"\bhdl\b"], "default_unit": "mg/dL", "general_range": "> 40"},
        {"name": "LDL Cholesterol", "aliases": [r"\bldl cholesterol\b", r"\bldl\b"], "default_unit": "mg/dL", "general_range": "< 100"},
        {"name": "Triglycerides", "aliases": [r"\btriglycerides?\b"], "default_unit": "mg/dL", "general_range": "< 150"},
        {"name": "Thyroid Stimulating Hormone (TSH)", "aliases": [r"\bthyroid stimulating hormone\b", r"\btsh\b"], "default_unit": "µIU/mL", "general_range": "0.4 - 4.0"},
        {"name": "Free T3", "aliases": [r"\bfree t3\b", r"\bft3\b"], "default_unit": "pg/mL", "general_range": "2.3 - 4.2"},
        {"name": "Free T4", "aliases": [r"\bfree t4\b", r"\bft4\b"], "default_unit": "ng/dL", "general_range": "0.8 - 1.8"},
        {"name": "Serum Calcium", "aliases": [r"\bcalcium\b", r"\bserum calcium\b"], "default_unit": "mg/dL", "general_range": "8.5 - 10.5"},
        {"name": "Serum Potassium", "aliases": [r"\bpotassium\b", r"\bk\+\b"], "default_unit": "mmol/L", "general_range": "3.5 - 5.0"},
        {"name": "Serum Sodium", "aliases": [r"\bsodium\b", r"\bna\+\b"], "default_unit": "mmol/L", "general_range": "135 - 145"},
        {"name": "Uric Acid", "aliases": [r"\buric acid\b"], "default_unit": "mg/dL", "general_range": "3.5 - 7.2"},
        {"name": "Bilirubin Total", "aliases": [r"\btotal bilirubin\b", r"\bbilirubin total\b"], "default_unit": "mg/dL", "general_range": "0.2 - 1.2"},
        {"name": "SGPT / ALT", "aliases": [r"\bsgpt\b", r"\balt\b", r"\balanine aminotransferase\b"], "default_unit": "U/L", "general_range": "< 45"},
        {"name": "SGOT / AST", "aliases": [r"\bsgot\b", r"\bast\b", r"\baspartate aminotransferase\b"], "default_unit": "U/L", "general_range": "< 40"},
        {"name": "Alkaline Phosphatase", "aliases": [r"\balkaline phosphatase\b", r"\balp\b"], "default_unit": "U/L", "general_range": "44 - 147"},
        {"name": "Vitamin D (25-OH)", "aliases": [r"\bvitamin d\b", r"\b25-oh vitamin d\b", r"\b25-hydroxy vitamin d\b"], "default_unit": "ng/mL", "general_range": "30 - 100"},
        {"name": "Vitamin B12", "aliases": [r"\bvitamin b12\b", r"\bb12\b", r"\bcobalamin\b"], "default_unit": "pg/mL", "general_range": "200 - 900"},
        {"name": "C-Reactive Protein (CRP)", "aliases": [r"\bc-reactive protein\b", r"\bcrp\b", r"\bhs-crp\b"], "default_unit": "mg/L", "general_range": "< 3.0"},
        {"name": "Serum Ferritin", "aliases": [r"\bferritin\b", r"\bserum ferritin\b"], "default_unit": "ng/mL", "general_range": "30 - 300"},
        {"name": "Serum Iron", "aliases": [r"\bserum iron\b", r"\biron\b"], "default_unit": "µg/dL", "general_range": "60 - 170"},
        {"name": "VLDL Cholesterol", "aliases": [r"\bvldl cholesterol\b", r"\bvldl\b"], "default_unit": "mg/dL", "general_range": "< 30"},
        {"name": "Serum Chloride", "aliases": [r"\bchloride\b", r"\bcl\b", r"\bcl-\b"], "default_unit": "mmol/L", "general_range": "96 - 106"}
    ]

    def _clean_text(self, text: str) -> str:
        """Normalizes unicode characters, dash glyphs, and units from OCR output."""
        text = re.sub(r'(\d)\s*[\ufffd\u2013\u2014\u2212~to\-]+\s*(\d)', r'\1 - \2', text)
        text = text.replace('\ufffdIU', 'µIU').replace('/\ufffdL', '/µL').replace('\ufffdL', 'µL').replace('\ufffdg', 'µg')
        return text

    def parse_report_text(self, text: str) -> List[Dict[str, Any]]:
        """
        Parses OCR text and returns list of structured test result dictionaries.
        Supports single-line rows and multi-line vertical table cells.
        Performs programmatic numerical comparison against report range or general medical range.
        """
        if not text or not text.strip():
            return []

        cleaned_text = self._clean_text(text)
        results: List[Dict[str, Any]] = []
        found_test_names = set()
        lines = [line.strip() for line in cleaned_text.split("\n") if line.strip()]

        for idx, line in enumerate(lines):
            # Check for known tests
            for test_def in self.KNOWN_TESTS:
                test_name = test_def["name"]
                if test_name in found_test_names:
                    continue

                matched_alias = None
                for alias in test_def["aliases"]:
                    if re.search(alias, line, re.IGNORECASE):
                        matched_alias = alias
                        break

                if not matched_alias:
                    continue

                # 1. Attempt on the same line
                parsed_item = self._extract_from_line(line, test_def, matched_alias)
                if parsed_item:
                    results.append(parsed_item)
                    found_test_names.add(test_name)
                    break

                # 2. Attempt on subsequent lines (vertical table layout)
                parsed_multiline = self._extract_from_subsequent_lines(lines, idx, test_def)
                if parsed_multiline:
                    results.append(parsed_multiline)
                    found_test_names.add(test_name)
                    break

        # 3. Match generic tabular rows
        for line in lines:
            if any(h in line.lower() for h in ["patient name", "date:", "doctor:", "laboratory", "reference range", "sample id", "fictional", "disclaimer"]):
                continue

            generic_match = self._extract_generic_row(line)
            if generic_match and generic_match["test_name"].lower() not in [r["test_name"].lower() for r in results]:
                results.append(generic_match)

        return results

    parse_results = parse_report_text

    def _extract_from_subsequent_lines(
        self,
        lines: List[str],
        current_idx: int,
        test_def: Dict[str, Any]
    ) -> Optional[Dict[str, Any]]:
        """
        Handles vertical/cell-separated tables where value, range, unit, and status
        are printed on separate consecutive lines.
        """
        canonical_name = test_def["name"]
        default_unit = test_def.get("default_unit", "")

        window = lines[current_idx + 1: current_idx + 6]
        if not window:
            return None

        val = None
        range_str = None
        unit_str = ""
        explicit_status = None

        for item in window:
            item_clean = item.strip()

            # Check if this item is the next test name (stop scanning window)
            if any(re.search(alias, item_clean, re.IGNORECASE) for td in self.KNOWN_TESTS for alias in td["aliases"]):
                break

            # 1. Check for report range: e.g. "12.0 - 15.5" or "0.4 - 4.0 µIU/mL" or "< 200"
            if not range_str and re.search(r"(\d+(?:[\.,]\d+)?\s*-\s*\d+(?:[\.,]\d+)?|[<>]\s*\d+(?:[\.,]\d+)?)", item_clean):
                m = re.search(r"(\d+(?:[\.,]\d+)?\s*-\s*\d+(?:[\.,]\d+)?|[<>]\s*\d+(?:[\.,]\d+)?)", item_clean)
                if m:
                    range_str = m.group(1).strip()
                    continue

            # 2. Check for explicit status words
            upper_word = item_clean.upper()
            if upper_word in ["LOW", "HIGH", "NORMAL", "CRITICAL LOW", "CRITICAL HIGH"]:
                explicit_status = "Low" if "LOW" in upper_word else ("High" if "HIGH" in upper_word else "Normal")
                continue

            # 3. Check for composite: numeric value followed by unit (e.g. "3.1 µIU/mL", "1.1 ng/dL")
            if val is None:
                comp_match = re.search(r"^(\d+(?:[\.,]\d+)?)\s*([a-zA-Z/%µ\^][a-zA-Z/%µ\^0-9\*\-\s]*)$", item_clean)
                if comp_match:
                    val = comp_match.group(1).replace(",", "")
                    if not unit_str:
                        unit_str = comp_match.group(2).strip()
                    continue

            # 4. Check for value: pure numeric value
            if val is None:
                val_m = re.search(r"^(\d+(?:[\.,]\d+)?)$", item_clean)
                if val_m:
                    val = val_m.group(1).replace(",", "")
                    continue
                val_m2 = re.search(r"^(\d+(?:[\.,]\d+)?)", item_clean)
                if val_m2:
                    val = val_m2.group(1).replace(",", "")
                    continue

            # 5. Check for standalone unit line
            if not unit_str and any(u in item_clean.lower() for u in ["g/dl", "mg/dl", "/µl", "/ul", "%", "fl", "pg", "cells", "mil", "u/l", "iu", "mmol", "ng/dl", "pg/ml", "lakh"]):
                unit_str = item_clean
                continue

        if val is None:
            return None

        effective_unit = unit_str or default_unit

        # Case A vs Case B vs Case C
        ref_range, ref_source, status = self._resolve_range_and_status(val, range_str, test_def, effective_unit, explicit_status)
        severity = self.calculate_severity(status, val, ref_range)

        return {
            "test_name": canonical_name,
            "value": str(val),
            "unit": effective_unit,
            "reference_range": ref_range,
            "reference_range_source": ref_source,
            "status": status,
            "severity": severity
        }

    def _extract_from_line(
        self,
        line: str,
        test_def: Dict[str, Any],
        alias_pattern: str
    ) -> Optional[Dict[str, Any]]:
        """
        Extracts value, unit, and reference range from a line that matched a test name on the same line.
        """
        canonical_name = test_def["name"]
        default_unit = test_def.get("default_unit", "")

        range_match = re.search(
            r"(?:(?:ref(?:erence)?\s*(?:range)?|normal)?[:\s\(\[])*([<>]?\s*\d+(?:[\.,]\d+)?\s*-\s*\d+(?:[\.,]\d+)?|[<>]\s*\d+(?:[\.,]\d+)?)(?:[\)\]])?",
            line,
            re.IGNORECASE
        )
        
        report_range = None
        if range_match:
            report_range = range_match.group(1).strip()

        # Remove the test name alias to isolate value and unit
        sub_line = re.sub(alias_pattern, "", line, flags=re.IGNORECASE).strip()
        sub_line = re.sub(r"^[:\s\-\|]+", "", sub_line).strip()

        val_match = re.search(r"(\d+(?:[\.,]\d+)?)", sub_line)
        if not val_match:
            return None

        raw_val = val_match.group(1).replace(",", "")
        val_end = val_match.end(1)

        after_val = sub_line[val_end:].strip()
        unit_match = re.search(r"^([a-zA-Z/%µ\^][a-zA-Z/%µ\^0-9\*\-\s]*)", after_val)
        unit = ""
        if unit_match:
            candidate_unit = unit_match.group(1).strip()
            if candidate_unit.lower() not in ["high", "low", "normal", "unknown", "to", "ref", "reference"]:
                unit = candidate_unit

        if report_range and unit and unit in report_range:
            unit = ""

        effective_unit = unit or default_unit
        ref_range, ref_source, status = self._resolve_range_and_status(raw_val, report_range, test_def, effective_unit)
        severity = self.calculate_severity(status, raw_val, ref_range)

        return {
            "test_name": canonical_name,
            "value": str(raw_val),
            "unit": effective_unit,
            "reference_range": ref_range,
            "reference_range_source": ref_source,
            "status": status,
            "severity": severity
        }

    def _extract_generic_row(self, line: str) -> Optional[Dict[str, Any]]:
        """
        Attempts to parse a generic row of format:
        [Test Name] [Value] [Unit] [Range]?
        """
        # Case A: row with explicit range
        pattern_with_range = r"^([A-Za-z\s\(\)/\-]{3,35})\s+(\d+(?:\.\d+)?)\s*([a-zA-Z/%µ\^][a-zA-Z/%µ\^0-9\*\-]{0,15})?\s+([<>]?\s*\d+(?:\.\d+)?\s*-\s*\d+(?:\.\d+)?|[<>]\s*\d+(?:\.\d+)?)"
        m = re.search(pattern_with_range, line)
        if m:
            test_name = m.group(1).strip()
            val = m.group(2).strip()
            unit = (m.group(3) or "").strip()
            ref_range = m.group(4).strip()

            if len(test_name) >= 3 and test_name.lower() not in ["test name", "reference", "date", "sample", "result", "normal range"]:
                status = self.determine_status(val, ref_range)
                severity = self.calculate_severity(status, val, ref_range)
                return {
                    "test_name": test_name,
                    "value": val,
                    "unit": unit,
                    "reference_range": ref_range,
                    "reference_range_source": "report",
                    "status": status,
                    "severity": severity
                }

        # Case B: row without range
        pattern_no_range = r"^([A-Za-z\s\(\)/\-]{3,35})\s+(\d+(?:\.\d+)?)\s*([a-zA-Z/%µ\^][a-zA-Z/%µ\^0-9\*\-]{0,15})?$"
        m2 = re.search(pattern_no_range, line)
        if m2:
            test_name = m2.group(1).strip()
            val = m2.group(2).strip()
            unit = (m2.group(3) or "").strip()
            if len(test_name) >= 3 and test_name.lower() not in ["test name", "reference", "date", "sample", "result", "normal range"]:
                # Check if test_name matches any known test
                matched_td = None
                for td in self.KNOWN_TESTS:
                    if test_name.lower() in td["name"].lower() or any(re.search(a, test_name, re.IGNORECASE) for a in td["aliases"]):
                        matched_td = td
                        break

                ref_range, ref_source, status = self._resolve_range_and_status(val, None, matched_td, unit)
                severity = self.calculate_severity(status, val, ref_range)

                return {
                    "test_name": test_name,
                    "value": val,
                    "unit": unit,
                    "reference_range": ref_range,
                    "reference_range_source": ref_source,
                    "status": status,
                    "severity": severity
                }

        return None

    def _resolve_range_and_status(
        self,
        value_str: str,
        report_range: Optional[str],
        test_def: Optional[Dict[str, Any]],
        unit_str: str = "",
        explicit_status: Optional[str] = None
    ):
        """
        Determines reference range, reference range source, and programmatic status.
        - CASE A (report range present): source = 'report', range = report_range, status computed against report_range.
        - CASE B (report range missing, but general range available): source = 'medical_knowledge', range = general_range, status computed against general_range.
        - CASE C (neither available): source = 'not_available', range = None, status = 'Unknown'.
        """
        # CASE A: Report provided range
        if report_range:
            status = explicit_status or self.determine_status(value_str, report_range)
            return report_range, "report", status

        # CASE B: Look up general medical reference range
        if test_def:
            general_range = None
            if "general_range_lakh" in test_def and "lakh" in unit_str.lower():
                general_range = test_def["general_range_lakh"]
            elif "general_range" in test_def:
                general_range = test_def["general_range"]

            if general_range:
                status = explicit_status or self.determine_status(value_str, general_range)
                return general_range, "medical_knowledge", status

        # CASE C: No reliable range available
        return None, "not_available", "Unknown"

    def determine_status(self, value_str: str, range_str: Optional[str]) -> str:
        """
        Calculates 'Low', 'Normal', 'High', or 'Unknown' programmatically.
        Compares numeric value against lower and upper bounds.
        """
        if not range_str or not value_str:
            return "Unknown"

        try:
            val = float(value_str)
        except ValueError:
            return "Unknown"

        range_clean = re.sub(r"\s+", " ", range_str.replace("–", "-").replace("to", "-")).strip()
        dash_match = re.search(r"(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)", range_clean)
        if dash_match:
            try:
                min_val = float(dash_match.group(1))
                max_val = float(dash_match.group(2))
                if min_val <= max_val:
                    if val < min_val:
                        return "Low"
                    elif val > max_val:
                        return "High"
                    else:
                        return "Normal"
            except ValueError:
                pass

        less_match = re.search(r"<\s*(\d+(?:\.\d+)?)", range_clean)
        if less_match:
            try:
                max_val = float(less_match.group(1))
                return "Normal" if val < max_val else "High"
            except ValueError:
                pass

        greater_match = re.search(r">\s*(\d+(?:\.\d+)?)", range_clean)
        if greater_match:
            try:
                min_val = float(greater_match.group(1))
                return "Normal" if val > min_val else "Low"
            except ValueError:
                pass

        return "Unknown"

    def calculate_severity(self, status: str, value_str: str, range_str: Optional[str]) -> str:
        """
        Calculates informational severity: 'Low', 'Moderate', 'High', or 'Unknown'.
        Severity reflects the degree of potential concern based on abnormality deviation.
        """
        st = status.capitalize()
        if st == "Normal":
            return "Low"
        if st not in ["Low", "High"] or not range_str or not value_str:
            return "Unknown"

        try:
            val = float(value_str)
            range_clean = re.sub(r"\s+", " ", range_str.replace("–", "-").replace("to", "-")).strip()
            dash_match = re.search(r"(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)", range_clean)
            if dash_match:
                mn = float(dash_match.group(1))
                mx = float(dash_match.group(2))
                span = mx - mn if mx > mn else 1.0
                if st == "Low":
                    diff = mn - val
                    # Marked drop (e.g. Platelets < 50k, Hb < 8.0)
                    if diff > 0.4 * span or val < 0.6 * mn:
                        return "High"
                    elif diff > 0.05 * span:
                        return "Moderate"
                    else:
                        return "Low"
                elif st == "High":
                    diff = val - mx
                    # Marked elevation (e.g. Glucose > 250, TSH > 15)
                    if diff > 0.6 * span or val > 1.8 * mx:
                        return "High"
                    elif diff > 0.05 * span:
                        return "Moderate"
                    else:
                        return "Low"
        except Exception:
            pass

        return "Moderate"

    def generate_overall_assessment(self, results: List[Dict[str, Any]]) -> Dict[str, Any]:
        """
        Calculates the Overall Report Assessment strictly from structured test results:
        1. OVERALL SEVERITY / LEVEL OF CONCERN:
           'Low Concern', 'Moderate Concern', 'High Concern', or 'Unknown'.
           Evaluates number of abnormalities, individual test severities, and multi-test patterns.
        2. OVERALL FINDINGS:
           Concise summary of abnormal vs normal parameters.
        3. POSSIBLE CONDITIONS / PATTERNS:
           Evidence-based patterns using non-diagnostic, cautious clinical phraseology.
        4. OVERALL EXPLANATION:
           Educational synthesis explaining all findings together.
        5. MEDICAL DISCLAIMER & REFERENCE RANGE NOTES:
           Clear medical safety notices.
        """
        total = len(results)
        if total == 0:
            return {
                "overall_severity": "Unknown",
                "overall_findings": "No structured laboratory tests were identified in this document.",
                "possible_patterns": [],
                "overall_explanation": "Unable to assess overall report severity because no laboratory biomarkers could be extracted.",
                "medical_disclaimer": "This assessment is for educational purposes only and is not a medical diagnosis. Please consult a qualified healthcare professional for interpretation and diagnosis.",
                "reference_range_note": None
            }

        # 1. Map tests by canonical lowercase key
        def _get_test(keywords: List[str]) -> Optional[Dict[str, Any]]:
            for r in results:
                name = r.get("test_name", "").lower()
                for kw in keywords:
                    if kw in name:
                        return r
            return None

        abnormal_tests = [r for r in results if str(r.get("status", "")).capitalize() in ["Low", "High"]]
        high_severity_tests = [r for r in results if r.get("severity") == "High"]
        moderate_severity_tests = [r for r in results if r.get("severity") == "Moderate"]

        # 2. Detect Clinical Patterns
        possible_patterns = []

        # (a) Thyroid Pattern (TSH + Free T4 / Free T3)
        tsh = _get_test(["thyroid stimulating hormone", "tsh"])
        ft4 = _get_test(["free t4", "ft4"])
        ft3 = _get_test(["free t3", "ft3"])
        if tsh:
            tsh_st = str(tsh.get("status", "")).capitalize()
            ft4_st = str(ft4.get("status", "")).capitalize() if ft4 else ""
            ft3_st = str(ft3.get("status", "")).capitalize() if ft3 else ""
            if tsh_st == "High" and (ft4_st == "Low" or ft3_st == "Low"):
                possible_patterns.append({
                    "pattern_name": "Possible hypothyroidism / underactive thyroid pattern",
                    "reason": "Elevated TSH combined with low Free T4.",
                    "clinical_note": "May be seen when thyroid hormone production is reduced. Laboratory results alone do not establish a diagnosis; clinical evaluation is required."
                })
            elif tsh_st == "Low" and (ft4_st == "High" or ft3_st == "High"):
                possible_patterns.append({
                    "pattern_name": "Possible hyperthyroidism / overactive thyroid pattern",
                    "reason": "Suppressed TSH combined with elevated thyroid hormone levels.",
                    "clinical_note": "Can be seen when thyroid hormone production is increased. Laboratory results alone do not establish a diagnosis; clinical evaluation is required."
                })
            elif tsh_st == "High" and ft4_st == "Normal":
                possible_patterns.append({
                    "pattern_name": "Possible subclinical thyroid variation pattern",
                    "reason": "Elevated TSH with normal Free T4.",
                    "clinical_note": "May represent early or mild thyroid responsiveness. Clinical follow-up is recommended."
                })

        # (b) Anemia / Hematologic Pattern (Hemoglobin + MCV)
        hb = _get_test(["hemoglobin", "hgb", "hb"])
        mcv = _get_test(["mcv", "mean corpuscular volume"])
        if hb and str(hb.get("status", "")).capitalize() == "Low":
            mcv_st = str(mcv.get("status", "")).capitalize() if mcv else ""
            if mcv_st == "Low":
                possible_patterns.append({
                    "pattern_name": "Possible microcytic anemia pattern",
                    "reason": "Low Hemoglobin combined with low MCV (microcytosis).",
                    "clinical_note": "Frequently associated with iron deficiency or hemoglobin variations. Laboratory results alone do not establish a diagnosis; clinical evaluation is required."
                })
            elif mcv_st == "High":
                possible_patterns.append({
                    "pattern_name": "Possible macrocytic anemia pattern",
                    "reason": "Low Hemoglobin with elevated MCV.",
                    "clinical_note": "May be associated with vitamin B12 or folate deficiency. Laboratory results alone do not establish a diagnosis; clinical evaluation is required."
                })
            else:
                possible_patterns.append({
                    "pattern_name": "Possible anemia-related pattern",
                    "reason": "Low Hemoglobin with normal MCV.",
                    "clinical_note": "Represents a normocytic pattern, which can sometimes be seen in acute blood loss, early nutritional variation, or anemia of chronic condition. Clinical correlation is required."
                })

        # (c) Glycemic Pattern (Glucose / HbA1c)
        glucose = _get_test(["fasting blood glucose", "glucose", "fbs"])
        hba1c = _get_test(["hba1c", "glycated hemoglobin"])
        if (glucose and str(glucose.get("status", "")).capitalize() == "High") or (hba1c and str(hba1c.get("status", "")).capitalize() == "High"):
            possible_patterns.append({
                "pattern_name": "Possible glycemic elevation pattern",
                "reason": "Elevated fasting blood glucose or HbA1c above reference threshold.",
                "clinical_note": "May be associated with prediabetes or diabetes mellitus. Requires physician correlation."
            })

        # (d) Lipid Pattern (Cholesterol / LDL / Triglycerides)
        chol = _get_test(["total cholesterol", "cholesterol"])
        ldl = _get_test(["ldl", "ldl cholesterol"])
        tg = _get_test(["triglycerides", "triglyceride"])
        if any(t and str(t.get("status", "")).capitalize() == "High" for t in [chol, ldl, tg]):
            possible_patterns.append({
                "pattern_name": "Possible dyslipidemia / lipid alteration pattern",
                "reason": "Circulating lipid markers above standard cardioprotective reference intervals.",
                "clinical_note": "May indicate elevated cardiovascular risk factors. Requires lifestyle and clinical evaluation."
            })

        # (e) Renal Pattern (Creatinine / BUN)
        creat = _get_test(["creatinine", "serum creatinine"])
        bun = _get_test(["bun", "blood urea nitrogen", "urea"])
        if (creat and str(creat.get("status", "")).capitalize() == "High") or (bun and str(bun.get("status", "")).capitalize() == "High"):
            possible_patterns.append({
                "pattern_name": "Possible altered renal clearance pattern",
                "reason": "Elevated serum creatinine or blood urea nitrogen.",
                "clinical_note": "Can be seen in dehydration or reduced kidney clearance. Requires physician correlation."
            })

        # (f) Hepatic Pattern (ALT / AST / Bilirubin)
        alt = _get_test(["sgpt", "alt", "alanine aminotransferase"])
        ast = _get_test(["sgot", "ast", "aspartate aminotransferase"])
        bili = _get_test(["bilirubin", "total bilirubin"])
        if any(t and str(t.get("status", "")).capitalize() == "High" for t in [alt, ast, bili]):
            possible_patterns.append({
                "pattern_name": "Possible hepatic transaminase elevation pattern",
                "reason": "Elevated liver enzymes or bilirubin.",
                "clinical_note": "May indicate liver cell irritation or biliary variation. Requires physician correlation."
            })

        # (g) Inflammatory / Infection Pattern (WBC)
        wbc = _get_test(["white blood cells", "wbc", "total wbc"])
        if wbc and str(wbc.get("status", "")).capitalize() == "High":
            possible_patterns.append({
                "pattern_name": "Possible leukocytosis / inflammatory pattern",
                "reason": "Elevated white blood cell count.",
                "clinical_note": "Can be seen in infection, physical stress, or inflammation. Requires physician correlation."
            })

        # 3. Calculate Overall Severity strictly from structured results
        if len(high_severity_tests) > 0 or len(moderate_severity_tests) >= 4 or (len(possible_patterns) >= 2 and len(abnormal_tests) >= 4):
            overall_severity = "High Concern"
        elif len(abnormal_tests) > 0 or len(moderate_severity_tests) > 0 or len(possible_patterns) > 0:
            overall_severity = "Moderate Concern"
        else:
            overall_severity = "Low Concern"

        # 4. Overall Findings
        used_medical_knowledge = any(r.get("reference_range_source") == "medical_knowledge" for r in results)
        range_source_label = "general reference ranges" if used_medical_knowledge else "laboratory reference ranges"

        if len(abnormal_tests) == 0:
            overall_findings = f"All {total} parameters are within the {range_source_label}."
        else:
            abnormal_parts = []
            for r in abnormal_tests:
                raw_name = r.get("test_name", "Test")
                short_name = raw_name
                if "TSH" in raw_name or "Thyroid Stimulating Hormone" in raw_name:
                    short_name = "TSH"
                elif "WBC" in raw_name or "White Blood Cells" in raw_name:
                    short_name = "WBC"
                elif "MCV" in raw_name:
                    short_name = "MCV"
                elif "Hemoglobin" in raw_name:
                    short_name = "Hemoglobin"
                elif "Free T4" in raw_name:
                    short_name = "Free T4"

                st = str(r.get("status", "")).capitalize()
                prefix = "low" if st == "Low" else "elevated"
                abnormal_parts.append(f"{prefix} {short_name}")

            if len(abnormal_parts) == 1:
                findings_list_str = abnormal_parts[0]
            elif len(abnormal_parts) == 2:
                findings_list_str = f"{abnormal_parts[0]} and {abnormal_parts[1]}"
            else:
                findings_list_str = ", ".join(abnormal_parts[:-1]) + f", and {abnormal_parts[-1]}"

            overall_findings = f"{len(abnormal_tests)} of {total} parameters are outside the {range_source_label}. The main findings are {findings_list_str}."

        # 5. Overall Explanation
        if len(abnormal_tests) == 0:
            overall_explanation = (
                "Overall, all identified laboratory biomarkers appear within standard reference intervals. "
                "These findings reflect expected baseline values. Regular wellness checkups and clinical correlation "
                "with your physician are recommended."
            )
        else:
            pattern_phrases = []
            if any("hypothyroid" in p["pattern_name"].lower() for p in possible_patterns):
                pattern_phrases.append("The elevated TSH together with low Free T4 can be seen in an underactive thyroid pattern, including hypothyroidism.")
            elif any("hyperthyroid" in p["pattern_name"].lower() for p in possible_patterns):
                pattern_phrases.append("The suppressed TSH together with elevated Free T4 can be seen in an overactive thyroid pattern, including hyperthyroidism.")

            if any("anemia" in p["pattern_name"].lower() for p in possible_patterns):
                pattern_phrases.append("The low Hemoglobin may represent an anemia-related pattern.")

            if any("glycemic" in p["pattern_name"].lower() for p in possible_patterns):
                pattern_phrases.append("The elevated blood sugar or HbA1c levels may indicate altered glycemic regulation.")

            if any("lipid" in p["pattern_name"].lower() for p in possible_patterns):
                pattern_phrases.append("The lipid parameters suggest lipid levels outside standard cardioprotective targets.")

            pattern_text = " ".join(pattern_phrases)
            overall_explanation = (
                f"Overall, the report shows a few findings that may require medical follow-up. {pattern_text} "
                "These findings should be interpreted together with symptoms, medical history, age, medications, "
                "and the laboratory's own reference ranges."
            ).strip()

        ref_note = None
        if used_medical_knowledge:
            ref_note = "Reference range was not provided by the laboratory. The displayed range is general medical context and may vary by laboratory and individual circumstances."

        return {
            "overall_severity": overall_severity,
            "overall_findings": overall_findings,
            "possible_patterns": possible_patterns,
            "overall_explanation": overall_explanation,
            "medical_disclaimer": "This assessment is for educational purposes only and is not a medical diagnosis. Please consult a qualified healthcare professional for interpretation and diagnosis.",
            "reference_range_note": ref_note
        }

report_parser = ReportParser()

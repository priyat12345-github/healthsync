import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { DoctorAuthProvider } from './context/DoctorAuthContext';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <DoctorAuthProvider>
        <App />
      </DoctorAuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);

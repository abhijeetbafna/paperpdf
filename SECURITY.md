# Security Policy — PaperPDF

## Supported Versions
PaperPDF is distributed as a static, client-side web application built from the `main` branch.

## Security Architecture
- **100% In-Browser Processing**: Documents never traverse a network or backend server.
- **Permanent Text Stream Replacement**: When editing or redacting existing text and exporting, PaperPDF replaces the underlying content stream on modified pages so removed text cannot be copied underneath.
- **Hardened HTTP Headers** (`vercel.json`):
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: no-referrer`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`

## Reporting a Vulnerability
If you discover a security issue in PaperPDF, please report it responsibly via GitHub Security Advisories or by opening an issue at https://github.com/abhijeetbafna/paperpdf/issues (avoid posting exploit details for sensitive user environments publicly).

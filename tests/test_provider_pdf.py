"""Παραστατικό παρόχου σε PDF με κάθε τρόπο εμφάνισης (python -m tests.test_provider_pdf)."""
import io
import os
import tempfile
import threading
import time
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

os.environ["MYDATA_DATA_DIR"] = tempfile.mkdtemp()
import app as A  # noqa: E402
import db  # noqa: E402

A.app.testing = True
ID = "AB12CD34EF56"
JS = "<body>…<script>setTimeout(() => document.body.innerHTML = '%s', 1500)</script>"
PAGES = {
    f"/direct/{ID}": b"%PDF-direct",
    f"/embed/{ID}": '<iframe src="/file?x=1"></iframe>',
    "/file?x=1": b"%PDF-embedded",
    f"/link/{ID}": f'<a href="/terms.pdf">Όροι</a><a href="/get/{ID}">Λήψη</a>',
    f"/get/{ID}": b"%PDF-linked",
    f"/base/{ID}": f'<head><base href="/get/"></head><body><a href="{ID}">PDF</a></body>',
    "/two/08b4a4cc-7208-46c5-8ae7-cd65ae7679be_bd9fhl8": '<iframe src="/html?x"></iframe>'
        '<a href="/dl?id=08b4a4cc-7208-46c5-8ae7-cd65ae7679be&t=bd9fhl8">PDF</a>',
    "/dl?id=08b4a4cc-7208-46c5-8ae7-cd65ae7679be&t=bd9fhl8": b"%PDF-two-ids",
    f"/frame/{ID}": f'<iframe style="height:200px" src="/long/{ID}"></iframe>',
    f"/long/{ID}": "<p style='break-after:page'>line</p>" * 5,
    f"/pegasus/{ID}": """<base href="/"><button onclick="invoice_print_pdf('7BFE47', 'el');">PDF</button>""",
    "/pegasus/einv07/invoice_print_pdf.php?auth_code=7BFE47&lang=el": b"%PDF-pegasus",
    f"/printonly/{ID}": '<html><head><base href="/x/"><link rel="stylesheet" href="a.css"></head><body><script>evil()</script>'
                        '<a href="javascript:window.print()">Εκτύπωση</a></body></html>',
    f"/eskap/{ID}": """<button onclick="printPage('/print.php?code=5DB6')">Εκτύπωση</button>""",
    "/print.php?code=5DB6": "<html><head></head><body>" + "<p style='break-after:page'>only-invoice</p>" * 3,
    f"/static/{ID}": '<html><head></head><body><a href="javascript:window.print()">Εκτύπωση</a>Μ.ΑΡ.Κ. 400016485866107'
                     '<img src="file:///secret.png"></body></html>',
    "/terms.pdf": b"%PDF-terms",
    "/filedocument/getfile?fileType=2&documentId=00000000-70cb-4866-6498-08df3abade55": "<body>too many requests</body>",
    "/filedocument/getfile?fileType=2&documentId=9b15b38f-70cb-4866-6498-08df3abade55": b"%PDF-parochos",
    "/filedocument/getfile?fileType=2&documentId=9b15b38f70cb4866649808df3abade55": b"%PDF-parochos-fd",
    f"/blank/{ID}": "<body></body>",
    f"/js/{ID}": JS % f'<a href="/get/{ID}">PDF</a>',
    f"/plain/{ID}": JS % '<h1>Invoice 777</h1><a href="/terms.pdf">Terms</a>',
}


class Provider(BaseHTTPRequestHandler):
    def do_GET(self):
        body = PAGES.get(self.path)
        self.send_response(200 if body else 404)
        self.send_header("Content-Type", "application/pdf" if isinstance(body, bytes) else "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(body if isinstance(body, bytes) else (body or "not found").encode())

    def log_message(self, *a):
        pass


srv = ThreadingHTTPServer(("127.0.0.1", 0), Provider)
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{srv.server_port}"

assert A._provider_pdf(f"{base}/direct/{ID}") == b"%PDF-direct"
assert A._provider_pdf(f"{base}/embed/{ID}") == b"%PDF-embedded"
assert A._provider_pdf(f"{base}/link/{ID}") == b"%PDF-linked", "όχι οι όροι χρήσης"
assert A._provider_pdf(f"{base}/base/{ID}") == b"%PDF-linked", "<base href>"
two = "08b4a4cc-7208-46c5-8ae7-cd65ae7679be_bd9fhl8"
assert A._provider_pdf(f"{base}/two/{two}") == b"%PDF-two-ids", "δύο αναγνωριστικά ενωμένα με _"
assert A._provider_pdf(f"{base}/pegasus/{ID}") == b"%PDF-pegasus"
assert A._provider_pdf(f"{base}/DocViewer/9b15b38f-70cb-4866-6498-08df3abade55") == b"%PDF-parochos"
assert A._provider_pdf(f"{base}/fd/9b15b38f70cb4866649808df3abade55:3") == b"%PDF-parochos-fd", "η μορφή του XML"
assert A._provider_pdf(f"{base}/DocViewer/00000000-70cb-4866-6498-08df3abade55") == b"", "σελίδα λάθους ≠ παραστατικό"
assert A._provider_pdf(f"{base}/missing/{ID}") == b"", "σελίδα σφάλματος δεν γίνεται PDF"
if A._find_browser():
    assert A._provider_pdf(f"{base}/js/{ID}") == b"%PDF-linked"
    pdf = A._provider_pdf(f"{base}/plain/{ID}")
    assert pdf.startswith(b"%PDF") and len(pdf) > 1000, "εκτύπωση της σελίδας"
    assert A._provider_pdf(f"{base}/blank/{ID}") == b"", "λευκή σελίδα δεν είναι παραστατικό"
    assert A._provider_pdf(f"{base}/eskap/{ID}").count(b"/Type /Page\n") >= 3, "eskap: τυπώνεται η σελίδα εκτύπωσης"
    pages = A._provider_pdf(f"{base}/frame/{ID}").count(b"/Type /Page\n")
    assert pages >= 5, f"το πλαίσιο τυπώνεται ολόκληρο, όχι κομμένο: {pages}"

# Χωρίς browser (π.χ. Docker): η σελίδα του παρόχου, όπως πριν.
db.init_db()
cid = db.add_company({"company_name": "Test", "AADE_VAT_NUMBER": "046949583"})
db.set_active_company_id(cid)
for mark, path in (("1", "direct"), ("2", "plain"), ("3", "printonly"), ("4", "eskap")):
    db.upsert_document(cid, "expense", {
        "mark": mark, "issue_date": "2026-01-10", "issuer_vat": "111", "invoice_type": "1.1", "lines": [],
        "raw_xml": f"<invoice><downloadingInvoiceUrl>{base}/{path}/{ID}</downloadingInvoiceUrl></invoice>"}, "classified")
A._find_browser = lambda: None
c = A.app.test_client()
assert A._html_pdf(f"{base}/printonly/{ID}") == b"", "σελίδα χωρίς ΜΑΡΚ (θέλει JavaScript): όχι κενό PDF"
try:
    import weasyprint  # noqa: F401  # μόνο στο Docker image
except (ImportError, OSError):
    assert A._provider_pdf(f"{base}/static/{ID}") == b""
else:
    assert A._provider_pdf(f"{base}/static/{ID}").startswith(b"%PDF"), "PDF από το HTML, χωρίς browser"
r = c.get("/document/1/pdf")
assert r.mimetype == "application/pdf" and r.data == b"%PDF-direct"
r = c.get("/document/2/pdf")
assert r.status_code == 302 and r.headers["Location"] == f"{base}/plain/{ID}"
# Πάροχος μόνο με window.print() (Impact): ανοίγει μόνο του το παράθυρο εκτύπωσης, απομονωμένο από την εφαρμογή.
r = c.get("/document/3/pdf")
csp, html = r.headers["Content-Security-Policy"], r.get_data(as_text=True)
assert r.status_code == 200 and "print())</script>" in html and f'<head><base href="{base}/x/">' in html, html
nonce = csp.split("'nonce-")[1].split("'")[0]
assert f'<script nonce="{nonce}">' in html and "<script>evil()" in html, "το script του παρόχου μένει χωρίς nonce"
assert '<link crossorigin="anonymous" rel="stylesheet"' in html, "αλλιώς ο Impact αρνείται τα CSS"
assert "sandbox" in csp and "allow-same-origin" not in csp and "unsafe-inline" not in csp
assert "only-invoice" in c.get("/document/4/pdf").get_data(as_text=True), "eskap: η σελίδα εκτύπωσης, όχι η σελίδα γύρω της"

# Μαζικά: φάκελος (ίδιος υπολογιστής) ή ZIP, με ονόματα «ημερομηνία επωνυμία ΑΦΜ σειρά-αριθμός».
db.upsert_supplier("111", 'Α/Φοι "Τεστ": ΟΕ')
for mark, typ in (("5", "1.1"), ("6", "5.1")):
    db.upsert_document(cid, "expense", {
        "mark": mark, "issue_date": "2026-01-10", "issuer_vat": "111", "invoice_type": typ, "series": "Δ/Α", "aa": "7", "lines": [],
        "raw_xml": f"<invoice><downloadingInvoiceUrl>{base}/direct/{ID}</downloadingInvoiceUrl></invoice>"}, "confirmed")
want = {"2026-01-10 Α-Φοι -Τεστ-- ΟΕ 111 Δ-Α-7.pdf", "2026-01-10 Α-Φοι -Τεστ-- ΟΕ 111 Δ-Α-7 6.pdf"}
folder = os.path.join(tempfile.mkdtemp(), "νέος")


def job(**data):
    r = c.post("/documents/pdf", data=data)
    assert r.status_code == 202, r.get_data(as_text=True)
    url = "/documents/pdf/" + r.json["id"]
    for _ in range(300):
        if (j := c.get(url).json)["ready"]:
            return j
        time.sleep(0.1)
    raise AssertionError("δεν τελείωσε")


j = job(marks=["5", "6", "2"], to="folder", folder=f'"{folder}"')
assert set(os.listdir(folder)) == want, os.listdir(folder)
assert (j["saved"], j["total"], len(j["missing"]), j["folder"], j["url"]) == (2, 3, 1, folder, ""), j
page = c.get("/invoices?view=confirmed").get_data(as_text=True)
assert 'name="marks"' in page and 'name="folder"' in page
j = job(marks=["5", "6", "2"], to="zip")
z = zipfile.ZipFile(io.BytesIO(c.get(j["url"]).data))
assert set(z.namelist()) == want | {"ΔΕΝ ΚΑΤΕΒΗΚΑΝ.txt"} and j["saved"] == 2, z.namelist()
j = job(marks=["2"], to="zip")
assert not j["url"] and len(j["missing"]) == 1, "τίποτα για λήψη"
assert c.get("/documents/pdf/none").status_code == 404 and c.post("/documents/pdf", data={"to": "zip"}).status_code == 422
c.post("/documents/pdf", data={"marks": ["5"], "to": "folder", "folder": "relative"})
assert not os.path.exists("relative"), "μόνο πλήρης διαδρομή"
far = {"REMOTE_ADDR": "192.168.1.50"}
assert c.post("/documents/pdf", data={"marks": ["5"], "to": "folder", "folder": folder}, environ_base=far).status_code == 403
assert 'name="folder"' not in c.get("/invoices?view=confirmed", environ_base=far).get_data(as_text=True)
print("ok")

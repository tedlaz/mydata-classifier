"""Καρτέλα συναλλασσόμενου για εκτύπωση (?print=1): όλα τα παραστατικά, χωρίς σελιδοποίηση / app.css.
Εκτέλεση: python -m tests.test_supplier_print"""
import os
import tempfile

os.environ["MYDATA_DATA_DIR"] = tempfile.mkdtemp()
import app as A  # noqa: E402
import db  # noqa: E402

A.app.testing = True
db.init_db()
cid = db.add_company({"company_name": "Α ΑΕ", "AADE_USER_ID": "u", "AADE_SUBSCRIPTION_KEY": "k"})
db.set_active_company_id(cid)
for i in range(60):  # > μία σελίδα της οθόνης
    db.upsert_document(cid, "expense", {
        "mark": str(1000 + i), "issue_date": "2026-01-10", "issuer_vat": "111", "invoice_type": "1.1",
        "total_net": 100.0, "total_vat": 24.0, "total_gross": 124.0,
        "lines": [{"line_number": 1, "net_value": 100.0, "vat_amount": 24.0, "vat_category": "1"}],
    }, "classified")
c = A.app.test_client()

screen = c.get("/suppliers/111/documents").get_data(as_text=True)
assert "print=1" in screen and 'target="_blank"' not in screen
p = c.get("/suppliers/111/documents?print=1").get_data(as_text=True)
assert "60 εγγραφές" in p and p.count("<tr") == 61, "όλα τα παραστατικά σε μία σελίδα"
assert "MARK" not in p and "Κατάσταση" not in p
assert "app.css" not in p and 'onclick="print()"' in p
from datetime import date  # noqa: E402
assert f"<title>{date.today().isoformat()} Καρτέλλα 111</title>" in p  # χωρίς επωνυμία → ΑΦΜ
# Οθόνη παραστατικού: ΑΦΜ εκδότη → καρτέλα του.
d = c.get("/document/1000").get_data(as_text=True)
assert "/suppliers/111/documents?back=" in d, "σύνδεσμος ΑΦΜ → καρτέλα"
# Βιβλίο εσόδων: ΑΦΜ λήπτη → καρτέλα του.
db.upsert_document(cid, "income", {"mark": "2000", "issue_date": "2026-02-01", "issuer_vat": "222", "invoice_type": "1.1",
    "total_net": 10.0, "total_vat": 2.4, "total_gross": 12.4, "lines": []}, "classified")
assert "/suppliers/222/documents?back=" in c.get("/document/2000").get_data(as_text=True), "ΑΦΜ λήπτη → καρτέλα"
print("OK")

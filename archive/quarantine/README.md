These two archived files are preserved for investigation only. Never import or display them.

The removed parliamentary generator in bccb96d5 copied 2024 candidates and randomized vote totals for 1999, 2004, 2009, 2014 and 2019. Its 2024 output also includes NOTA in candidate rankings, defaults missing disclosures and uses unsafe seat identifiers. The official flag on these files is unreliable. The current parliamentary member directory is separate.

For a read-only comparison, use Python 3.11+ with PyMuPDF. Run scripts/eci_assembly_reports.py, scripts/eci_extract_results.py and scripts/eci_lok_sabha_2024.py in that order with the same empty external cache directory as their argument. Run scripts/eci_audit_results.py with that directory and an output CSV path. Review ambiguous names, boundary changes, by-elections and differences against the original report before making any changes.

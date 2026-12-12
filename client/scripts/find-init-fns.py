with open('E:/AiWriter/client/web-dist/assets/index-CQbDFu4o.js', 'r', encoding='utf-8') as f:
    code = f.read()

import re
for fn in ['Ov', 'Xm', 'F6', 'OB', '\\$B']:
    m = re.search(r'\b' + fn + r'\s*=', code)
    if not m:
        m = re.search(r'function\s+' + fn + r'\b', code)
    if m:
        pos = m.start()
        print(f'=== {fn} at {pos} ===')
        print(code[pos:pos+250])
    else:
        print(f'=== {fn} NOT FOUND ===')

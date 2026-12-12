with open('E:/AiWriter/client/web-dist/assets/index-CQbDFu4o.js', 'r', encoding='utf-8') as f:
    code = f.read()

import re
for varname in ['TT', 'cc', 'e']:
    m = re.search(r'\b(var|let|const)\s+' + varname + r'\b\s*=', code)
    if m:
        pos = m.start()
        print(f'=== {varname} at {pos} ===')
        print(code[pos:pos+150])
    else:
        # search as import alias
        m2 = re.search(r'as\s+' + varname + r'\b', code)
        if m2:
            pos = m2.start()
            print(f'=== {varname} AS IMPORT at {pos} ===')
            print(code[pos-50:pos+100])
        else:
            print(f'=== {varname} NOT FOUND ===')

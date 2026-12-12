with open('E:/AiWriter/client/web-dist/assets/index-CQbDFu4o.js', 'r', encoding='utf-8') as f:
    code = f.read()

import re
matches = [m.start() for m in re.finditer(r'\$m', code)]
print('Matches count:', len(matches))
for pos in matches[:5]:
    print('Match at', pos, code[pos-50:pos+100])

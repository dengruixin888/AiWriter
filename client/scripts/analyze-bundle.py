with open('E:/AiWriter/client/web-dist/assets/index-CQbDFu4o.js', 'r', encoding='utf-8') as f:
    code = f.read()

# Let's search for top-level code that could loop or block
# Look for while loops
import re
whiles = [m.start() for m in re.finditer(r'\bwhile\s*\(', code)]
print('While loops count:', len(whiles))
for pos in whiles:
    print('WHILE at', pos, code[pos:pos+150])

fors = [m.start() for m in re.finditer(r'\bfor\s*\(', code)]
print('For loops count:', len(fors))
# Check if any for loop has suspicious conditions (e.g. infinite or large)
for pos in fors:
    header = code[pos:pos+60]
    if ';;' in header or 'true' in header:
        print('SUSPICIOUS FOR at', pos, code[pos:pos+150])

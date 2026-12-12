with open('E:/AiWriter/client/web-dist/assets/index-CQbDFu4o.js', 'r', encoding='utf-8') as f:
    code = f.read()

idx = code.find('BEFORE_RENDER')
print('Code around BEFORE_RENDER:')
print(code[idx-200:idx+300])

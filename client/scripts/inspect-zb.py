with open('E:/AiWriter/client/web-dist/assets/index-CQbDFu4o.js', 'r', encoding='utf-8') as f:
    code = f.read()

idx = code.find('function zB()')
print('Code at function zB():')
print(code[idx:idx+600])

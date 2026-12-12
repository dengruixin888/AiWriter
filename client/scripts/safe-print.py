with open('E:/AiWriter/frontend-bridge.js', 'r', encoding='utf-8') as f:
    text = f.read()

# find functions or markers around 4500-4757
lines = text.splitlines()
print(f'Total lines: {len(lines)}')
for i in range(4580, len(lines)):
    try:
        # print safe ascii
        safe = lines[i].encode('ascii', 'replace').decode('ascii')
        print(f'{i+1}: {safe}')
    except Exception as e:
        print(f'{i+1}: <error {e}>')

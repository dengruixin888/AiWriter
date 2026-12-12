with open('E:/AiWriter/frontend-bridge.js', 'r', encoding='utf-8') as f:
    lines = f.readlines()

print('Total lines in frontend-bridge.js:', len(lines))

# Search for comments, headers, or new functions added at the end
print('Last 100 lines:')
for line in lines[-100:]:
    print(line, end='')

with open('E:/AiWriter/client/web-dist/assets/index-BTWymUla.css', 'r', encoding='utf-8') as f:
    css = f.read()

idx = css.find('mz-boot')
if idx != -1:
    print('CSS for mz-boot:')
    print(css[max(0, idx-100):idx+400])
else:
    print('mz-boot not found in CSS')

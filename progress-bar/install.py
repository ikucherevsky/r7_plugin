"""Подключение счётчиков к стандартному ярлыку текущего пользователя."""
from pathlib import Path
import os
import shutil
import subprocess
import sys
import tempfile
from hashlib import sha256
from launch import resources, base, launcher, current
from instrument import instrument

here = Path(__file__).resolve().parent
data = Path(os.environ.get('XDG_DATA_HOME') or Path.home() / '.local/share')
apps = data / 'applications'
standard = 'r7-office-desktopeditors.desktop'
desktop = apps / standard
target = data / 'r7-progress-resources'
plugin = data / 'r7-office/editors/sdkjs-plugins/{346D876A-92C5-4600-8565-AD5B980F803A}'
old = apps / 'r7-progress.desktop'
# Обновляем только известную поставку, сохраняя прежние файлы для отката.
previous = {
    'index.html': '1edd43a8c2388dc315522c2219b0dfeda5420e7f6cad0a4579515af9a4de3934',
    'sdk-all.js': '388cb5d07116b293e369ff7cbef3b62f2b63129d0c7cf1fd99d21b38cc6e3097',
    'plugin/progress.css': 'a9622b607469cf65dc471540da2d5f57bc5e39aa303008876dfdd3a0a754bd4b',
    'plugin/progress.js': '1b3a0b1d2d3b6acc8e50e39b81d2b30b1265a11cafb34101ea545af68b5099dd',
    'plugin/config.json': 'f57b4abbeb7d2faa121bb61c14e0da3fc67cbe54a5a3cd909aec635ace71e6aa',
}
release12 = {
    'index.html': 'e1075bab422063720a3cf626be2563c957407994e53bf80fe34f4bf4018db395',
    'sdk-all.js': '6ce9d9e8ee70b996ad3f9456dc6e96f52fd56486f860c6bbd2877f0543d2a2e6',
    'plugin/progress.css': '77b5d92c55bffcad18193ac8d61f125d3dafba82d4ab1d0a4b2356c69953aaab',
    'plugin/progress.js': 'c4ce3eb2938c04a1d21625243ecbf0a3c67a4f4391ed5eb2311e343da973eb86',
    'plugin/config.json': '3d523459db58e630073d5d4aab5f562a9feed4cc172e4376fbeb301be7305fa1',
}
release13 = {
    'index.html': 'dc1a6b33e091f815b5a6d75d7645bbd06c55e69395d4d047bcf11d10eff85205',
    'sdk-all.js': '34680250f0b1e834111d62b4264ff25285e4a25bf61abddacd0b3de479abc5ef',
    'plugin/config.json': '01289a77a497b2c3174df1a72c6684a0773f99282e796c9bd88bdfd9d4d3eaa1',
}
release131 = {'index.html': 'c924f4ddc0024499e60208d5b3fbc22c9012b86e4543409137430552194bcc5d', 'sdk-all.js': '7596d7987020b10506ed394c95006f05f1cc69532a67ab1f48add2d54043225a', 'plugin/config.json': '4d00072bc890f61e4e01b6de360971012e40e5ceced7608d679e4067a8569beb', 'plugin/progress.js': '3af5ecb34fd13442d601d3922d2a41f94eb695e90754482ac362cb96cd901d89'}
release140 = {'index.html': '5607bd846560c8f671a373f8e3182a1a8bef85e1e90d70b7c90515d67dae9246', 'sdk-all.js': 'b44da5706c12039dd2c547e1bdeb4acf7027162a039e8b7b18ecaa4e538262ba', 'plugin/config.json': 'da76c9cb137c23424931573498511e7ec5cc32c6229739db665e3f4af5bac975', 'plugin/progress.css': 'c591ae7139ac2ce825073d134a0852a1f285e4fd806362f7b359ba7822f35ba7', 'plugin/progress.js': 'f1e1aa29e6a405247bfc25233746005c2e955e1747d5eeb77d48bbf64598e861'}
release150 = {
    'index.html': 'b0ff27ea64533490f49163f829e47434d45c74dc5c52ebbf4dd6bdcbafdfda68',
    'sdk-all.js': 'fdebc778929a6ec3f6e9f5a4391c8d4f98075f13bd6046c349db040a06202bfc',
    'plugin/config.json': '2666c779aa87c6a8dedcdb421a7ce4d3e1398da1705cda2c4b7cc2eb1f293dd5',
}
release160 = {
    'index.html': '304d3f560636dbba7fb18114d72a16a77de036ce5bcdaa6c34009eb080f73619',
    'sdk-all.js': '10f241c5e0d86742eef50b88f453290b618df228bf7a22ae0d5c5722c07900d2',
    'plugin/config.json': '5f8ae964ecd75d4ee9451cdd7f050d75831c2b6194863f0c19c6d5ff45142863',
}
release161 = {
    'plugin/progress.js': '4b9ab4c2ccfe30915bc13162dbca13ea64254136d9b75e3f054e463d0c3fbcba',
    'launch.py': 'd0236a72cf1b917d290c67c4a6a1b13e0992755ec7b85ecf201bd6413de0f2e0',
    'sdk-all.js': '2c8adf50b03ea2e67f26205155c39e4ea3d5145c8760c289cd5aae5365e56581',
    'plugin/config.json': '6eafcf4ff266f2978b4a93ccdf7b934997fc5c03ecd288e13512e539d379ef65',
}
release170 = {
    'index.html': '3087c3cb722f53f67d2c4f703fbeeed53d667d907a05ca76b98c52d65aa5e499',
    'plugin/progress.css': 'a3e084435a3107246acfe63395e89e1b957037f363d82f28b2946af2bb45b6a5',
    'plugin/config.json': 'b5f429ff5b31eb0e9bb6d2be30a46bf5ca9a7b9d1b4e6fbf421c5fa1a30655a7',
}
release171 = {
    'index.html': '1edae4469308d18d87d1a2606fbe66afe137fde00273b79520bc6c10b95a2449',
    'plugin/config.json': '1e03eb8cf2a19869d8944f7595ef6f92a1e7d300d34246d8fa62648e6af66bb6',
}
legacy171 = {'index.html': '6d0ad09d5e6dc54f61b2bc25c20b2cf519662dbfb526695dd5b582b6ca3cfcc3'}
release172 = {
    'index.html': '57386860f32c0a9eb0591f3715352f687bcd857f3b786959e7f0379f843b4a17',
    'plugin/config.json': '484ba5ce6f279d28128e7d6a25b54a7dbba92db2c103614da9a9d40405e32df2',
}
legacy172 = {'index.html': 'a77a9f6556d1883a46ad6fc0586d501ed12ba3e2456d59022229c2f183dcf13e'}
release173 = {
    'index.html': '6c7a95d2fabb4484905bca2c6a67a924f72774e6946c10ef642a02a9d632adf2',
    'plugin/config.json': '82edc4e46b6cd6a5185e31470c7ef241d78b3be5ef0f4610e61f4fe3903cb5ca',
}
legacy173 = {'index.html': 'a717130b8eee5cf1e37e784865c5065cad83093b43d868a22d5ce86884403b52'}
release174 = {
    'index.html': 'ba166cdf0f8578ec23951c0a1a612e4edfb2ecd2268e195689f114eff3a93fa5',
    'plugin/config.json': '3a5c311193eb067fced08e16a991ec548fab580eb695542c5c81b4b05c563399',
}
if any(p.is_symlink() for p in (plugin, target, desktop)):
    sys.exit('Обнаружена символическая ссылка. Установка отменена.')
for name, checksum in resources.items():
    if sha256((base / name).read_bytes()).hexdigest() != checksum:
        sys.exit('Неизвестная версия Р7. Установка отменена.')
apps.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory(dir=data) as temp:
    folder = Path(temp)
    staged = folder / 'resources'
    staged.mkdir()
    sdk, page = [base / name for name in resources]
    (staged / sdk.name).write_text(instrument(sdk.read_bytes()))
    (staged / 'build').write_text(next(iter(resources.values())))
    if shutil.which('node'):
        check = subprocess.run(['node', '--check', staged / sdk.name], stderr=subprocess.PIPE)
        if check.returncode:
            sys.exit('Ошибка синтаксиса локальной копии SDK. Установка отменена.')
    html = page.read_text()
    css = (here / 'plugin/progress.css').read_text()
    script = '\n'.join((here / file).read_text() for file in ('meter.js', 'open.js'))
    marker = '<div id="loading-mask" class="loadmask">'
    assert html.count(marker) == 1
    html = html.replace('</head>', '<style>' + css + '</style></head>')
    (staged / page.name).write_text(html.replace(marker, ('<script data-r7-build="4051">' if resources == current else '<script>') + script + '</script>' + marker))
    shutil.copyfile(here / 'launch.py', staged / 'launch.py')
    source = (Path('/usr/share/applications') / standard).read_text()
    assert 'Exec=' + launcher + ' %U' in source
    path = str(target / 'launch.py').replace('%', '%%')
    for char in ['\\', '"', '`', '$']:
        path = path.replace(char, '\\' + char)
    text = source.replace('Exec=' + launcher, 'Exec=/usr/bin/python3 "' + path + '"')
    (folder / standard).write_text(text)
    subprocess.run(['desktop-file-validate', folder / standard], check=True)
    subprocess.run(['/usr/bin/bwrap', '--bind', '/', '/', '--dev-bind', '/dev', '/dev',
                    '--ro-bind', staged / sdk.name, sdk,
                    '--ro-bind', staged / page.name, page, '--', '/bin/true'], check=True)
    if desktop.exists() and desktop.read_text() != text:
        sys.exit('Локальный ярлык изменён. Установка отменена.')
    replacements = []
    for src in [*staged.iterdir(), *(here / 'plugin').iterdir()]:
        is_plugin = src.parent != staged
        dest = (plugin if is_plugin else target) / src.name
        key = ('plugin/' if is_plugin else '') + src.name
        if dest.is_symlink():
            sys.exit(f'Файл является ссылкой. Установка отменена. {dest}')
        if dest.exists():
            digest = sha256(dest.read_bytes()).hexdigest()
            if digest == sha256(src.read_bytes()).hexdigest():
                continue
            if digest not in (previous.get(key), release12.get(key), release13.get(key), release131.get(key), release140.get(key), release150.get(key), release160.get(key), release161.get(key), release170.get(key), release171.get(key), legacy171.get(key), release172.get(key), legacy172.get(key), release173.get(key), legacy173.get(key), release174.get(key)):
                sys.exit(f'Неизвестная версия файла. Установка отменена. {dest}')
        replacements.append((src,dest,key))
    target.mkdir(exist_ok=True)
    plugin.mkdir(parents=True,exist_ok=True)
    backup = None
    for src,dest,key in replacements:
        if dest.exists():
            if backup is None:
                backup = Path(tempfile.mkdtemp(prefix='backup-',dir=target))
                print('Резервная копия', backup)
            (backup / key).parent.mkdir(parents=True,exist_ok=True)
            shutil.copy2(dest,backup / key)
        # Не перезаписываем содержимое файлов, уже подключённых к процессу Р7.
        with tempfile.NamedTemporaryFile(dir=dest.parent,delete=False) as out:
            out.write(src.read_bytes())
        Path(out.name).replace(dest)
    if not desktop.exists():
        (folder / standard).rename(desktop)
if old.is_file() and ('Exec="' + str(data / 'r7-progress/DesktopEditors') + '" %F') in old.read_text():
    old.rename(target / 'previous.desktop')
subprocess.run(['update-desktop-database', apps], check=True)
print(desktop)

#!/usr/bin/python3
"""Запуск штатного Р7 с двумя локальными ресурсами табличного редактора."""
from hashlib import sha256
import os
from pathlib import Path
import sys

base = Path('/opt/r7-office/desktopeditors')
root = Path(__file__).resolve().parent
launcher = '/usr/bin/r7-office-desktopeditors'
legacy = {
    'editors/sdkjs/cell/sdk-all.js': '4093e284b41a5ea9e62985b35b7c18ebc556d8119281b019b2be3c1164804261',
    'editors/web-apps/apps/spreadsheeteditor/main/index.html': '873bb935059282332d505e0a7b9952ffc20da994b44e63ddd32e620a27184c02',
}


sdk, page = legacy
current = {
    sdk: '98887d33322235983ed557c057ade25b648e6b865464f066fb667ac8874b05a2',
    page: '23f2d278e82bf2ea3412f9b629c5a5e497589a6d6573fb9fdadd46b32095db2b',
}
resources = current if sha256((base / sdk).read_bytes()).hexdigest() == current[sdk] else legacy


def command():
    original = [launcher, *sys.argv[1:]]
    args = ['/usr/bin/bwrap', '--bind', '/', '/', '--dev-bind', '/dev', '/dev']
    if not os.access(args[0], os.X_OK):
        return original
    if not (root / "build").is_file() or (root / "build").read_text() != resources[sdk]:
        return original
    for name, checksum in resources.items():
        local = root / Path(name).name
        system = base / name
        if not local.is_file() or sha256(system.read_bytes()).hexdigest() != checksum:
            return original
        args.extend(['--ro-bind', str(local), str(system)])
    return [*args, '--', *original]


if __name__ == '__main__':
    args = command()
    os.execv(args[0], args)

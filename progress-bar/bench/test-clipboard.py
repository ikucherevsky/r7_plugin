"""Проверка условия группировки на установленной сборке без запуска Р7."""
from pathlib import Path
import sys
import re
from subprocess import run

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from instrument import instrument
from launch import base

sdk = instrument((base/'editors/sdkjs/cell/sdk-all.js').read_bytes())
expr = re.search(r'n&&[^,;{}]{0,180}?this\.copyPasteObj[^,;{}]{0,160}?&&n\.nRow\+', sdk)
assert expr
condition = expr.group().split('&&n.nRow+')[0]
run(['node','-e', """
const assert = require('node:assert/strict');
const QL = {cellformulatypeArray:1};
const aR = {cellformulatypeArray:1};
function shouldGroup(n,r){return Boolean(""" + condition + """);}
const incoming={si:null,t:0},shared={si:0,t:0},array={si:null,t:1};
const clipboard={copyPasteObj:{isCopyPaste:true}},file={copyPasteObj:{isCopyPaste:false}};
assert.equal(shouldGroup.call(clipboard,incoming,incoming),false);
assert.equal(shouldGroup.call(file,incoming,incoming),true);
assert.equal(shouldGroup.call({},incoming,incoming),true);
assert.equal(shouldGroup.call(clipboard,incoming,shared),true);
assert.equal(shouldGroup.call(clipboard,null,incoming),false);
assert.equal(shouldGroup.call(file,array,incoming),false);
assert.equal(shouldGroup.call(file,incoming,array),false);
"""],check=True)
print('Группировка при открытии и в буфере проверена.')

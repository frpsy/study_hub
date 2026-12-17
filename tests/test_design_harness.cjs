const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.resolve(__dirname,'..',name),'utf8');

test('design-audit entry points resolve the common contract', () => {
  assert.match(read('CLAUDE.md'), /^@AGENTS\.md$/m);
  const contract = 'docs/DESIGN_HARNESS.md';
  assert.ok(read(contract).includes('AI Autonomous Design Harness v3.0'));
  const agents = read('AGENTS.md');
  assert.ok(agents.includes(contract));
  ['빠른 검수','전체 검수','자율 개선 및 재검증','종료'].forEach((label,i) =>
    assert.ok(agents.includes('['+(i+1)+'] '+label)));
  for (const root of ['.agents','.claude']) {
    const skill = read(root + '/skills/design-audit/SKILL.md');
    assert.match(skill, /^---\r?\nname: design-audit\r?\ndescription: .+\r?\n---/);
    assert.ok(skill.includes(contract));
  }
  for (const mode of ['quick','full']) {
    assert.ok(JSON.parse(read('package.json')).scripts['design:'+mode].includes('tests/reader.spec.cjs'));
  }
});

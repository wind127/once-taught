import assert from 'node:assert/strict'
import test from 'node:test'
import { applies, tasks } from '../src/domains.js'

test('recognize specific artifacts even with a generic task verb', () => {
  const samples = [
    ['给园林入口做一张导览图。', '绘图'],
    ['重排整套投影片。', '演示文稿'],
    ['为考古发现撰写研究简报。', '研究'],
    ['Sketch the interface of a plant care app.', '界面设计'],
    ['整理对话中的每条表决记录。', '会议'],
    ['Plan a classroom activity on fractions.', '教学'],
    ['Create a risk register for the next release.', '项目管理'],
    ['为读者写一张明信片。', '写作'],
    ['重新剪辑这段延时摄影。', '视频'],
    ['Clean the WAV track before export.', '音频'],
    ['核对这本书的两个英文译本。', '翻译'],
    ['给运营部准备一份简报。', '汇报'],
  ]
  for (const [prompt, domain] of samples) assert.deepEqual(tasks(prompt), [domain], prompt)
})

test('actions disambiguate subject nouns without making them global aliases', () => {
  const samples = [
    ['Compare the two samples for differences in variance.', '数据分析'],
    ['分析几组观测值的差异。', '数据分析'],
    ['为设备维护项目分配人力。', '项目管理'],
    ['Implement a validator for the configuration.', '编程'],
    ['Highlight duplicate cells in the sheet.', '电子表格'],
  ]
  for (const [prompt, domain] of samples) assert.deepEqual(tasks(prompt), [domain], prompt)
  for (const prompt of ['有新项目。', 'The two samples are here.', '这是一种差异。'])
    assert.deepEqual(tasks(prompt), [], prompt)
})

test('custom labels respect non-BMP digits without treating emoji as word characters', () => {
  const domains = ['atlas']
  assert.deepEqual(applies('atlas𐒠', domains), [])
  assert.deepEqual(applies('𐒠atlas', domains), [])
  assert.deepEqual(applies('🌐atlas🌐', domains), domains)
})

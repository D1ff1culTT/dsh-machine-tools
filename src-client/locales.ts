/**
 * Locale dictionaries for the sidebar entry and the ledger dialog.
 *
 * @module dsh-machine-tools/client/locales
 */

/** The `machine-tools` namespace key union. */
export type MachineToolsKey =
  | 'entry'
  | 'title'
  | 'close'
  | 'search'
  | 'add'
  | 'verify'
  | 'export'
  | 'refresh'
  | 'edit'
  | 'delete'
  | 'save'
  | 'cancel'
  | 'back'
  | 'empty'
  | 'emptyFiltered'
  | 'stats.total'
  | 'stats.mine'
  | 'stats.unavailable'
  | 'stats.unverified'
  | 'field.name'
  | 'field.kind'
  | 'field.summary'
  | 'field.install'
  | 'field.version'
  | 'field.path'
  | 'field.tags'
  | 'field.notes'
  | 'hint.name'
  | 'hint.summary'
  | 'hint.install'
  | 'hint.path'
  | 'hint.tags'
  | 'hint.notes'
  | 'required'
  | 'kind.all'
  | 'kind.cli'
  | 'kind.library'
  | 'kind.service'
  | 'kind.config'
  | 'kind.other'
  | 'status.missing'
  | 'status.present'
  | 'status.unknown'
  | 'confirm.delete'
  | 'error.load'
  | 'error.save'
  | 'saved'
  | 'form.new'
  | 'form.edit'
  | 'source.ui'
  | 'source.session'
  | 'source.manual'
  | 'file'

/** English copy. */
export const en: Record<MachineToolsKey, string> = {
  entry: 'Tool ledger',
  title: 'Machine tool ledger',
  close: 'Close',
  search: 'Search name, command, tag…',
  add: 'Declare tool',
  verify: 'Check on disk',
  export: 'Export',
  refresh: 'Refresh',
  edit: 'Edit',
  delete: 'Delete',
  save: 'Save',
  cancel: 'Cancel',
  back: 'Back to list',
  empty: 'No tools declared yet. When a session installs or configures a tool, it records it here so other sessions reuse it.',
  emptyFiltered: 'No entry matches this filter.',
  'stats.total': 'Total',
  'stats.mine': 'This session',
  'stats.unavailable': 'Not found',
  'stats.unverified': 'Unverified',
  'field.name': 'Name',
  'field.kind': 'Kind',
  'field.summary': 'Summary',
  'field.install': 'Install command',
  'field.version': 'Version',
  'field.path': 'Path',
  'field.tags': 'Tags',
  'field.notes': 'Notes',
  'hint.name': 'Executable or package name, e.g. ripgrep.',
  'hint.summary': 'One line another session needs: what it does and when to use it.',
  'hint.install': 'The exact command that installs it again.',
  'hint.path': 'Absolute executable path, when known.',
  'hint.tags': 'Comma-separated search terms.',
  'hint.notes': 'Credentials, required flags, or gotchas.',
  required: 'Required',
  'kind.all': 'All',
  'kind.cli': 'CLI',
  'kind.library': 'Library',
  'kind.service': 'Service',
  'kind.config': 'Config',
  'kind.other': 'Other',
  'status.missing': 'not found on disk',
  'status.present': 'present on disk',
  'status.unknown': 'not verified',
  'confirm.delete': 'Delete "{name}" from the ledger? Other sessions will stop seeing it.',
  'error.load': 'Could not load the ledger: {message}',
  'error.save': 'Could not save: {message}',
  saved: 'Saved.',
  'form.new': 'Declare a tool',
  'form.edit': 'Edit {name}',
  'source.ui': 'added in the UI',
  'source.session': 'declared by a session',
  'source.manual': 'manual entry',
  file: 'Ledger file: {file}',
}

/** Chinese copy. */
export const zh: Record<MachineToolsKey, string> = {
  entry: '工具台账',
  title: '本机工具台账',
  close: '关闭',
  search: '搜索名称、命令、标签…',
  add: '声明工具',
  verify: '校验本机',
  export: '导出',
  refresh: '刷新',
  edit: '编辑',
  delete: '删除',
  save: '保存',
  cancel: '取消',
  back: '返回列表',
  empty: '还没有声明任何工具。某个会话安装或配置工具后，会记录在这里，供其他会话直接复用。',
  emptyFiltered: '没有符合筛选条件的条目。',
  'stats.total': '总计',
  'stats.mine': '本会话',
  'stats.unavailable': '本机缺失',
  'stats.unverified': '未校验',
  'field.name': '名称',
  'field.kind': '类型',
  'field.summary': '用途',
  'field.install': '安装命令',
  'field.version': '版本',
  'field.path': '路径',
  'field.tags': '标签',
  'field.notes': '备注',
  'hint.name': '可执行文件名或包名，例如 ripgrep。',
  'hint.summary': '一句话说明它做什么、什么时候该用，供其他会话判断。',
  'hint.install': '能够重新安装它的完整命令。',
  'hint.path': '已知的绝对可执行路径。',
  'hint.tags': '用逗号分隔的搜索词。',
  'hint.notes': '凭据、必填参数或容易踩的坑。',
  required: '必填',
  'kind.all': '全部',
  'kind.cli': '命令行',
  'kind.library': '库',
  'kind.service': '服务',
  'kind.config': '配置',
  'kind.other': '其他',
  'status.missing': '本机未找到',
  'status.present': '本机已存在',
  'status.unknown': '未校验',
  'confirm.delete': '确定从台账删除「{name}」吗？其他会话将不再看到它。',
  'error.load': '加载台账失败：{message}',
  'error.save': '保存失败：{message}',
  saved: '已保存。',
  'form.new': '声明工具',
  'form.edit': '编辑 {name}',
  'source.ui': '界面添加',
  'source.session': '会话声明',
  'source.manual': '手动录入',
  file: '台账文件：{file}',
}

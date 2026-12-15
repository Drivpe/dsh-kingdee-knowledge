window.__ModuleLoader__.load({
  id: 'dsh-kingdee-knowledge',
  factory: (require) => {
    const module = { exports: {} }
    const exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })
    const { jsx, jsxs } = require('react/jsx-runtime')
    const { useCallback } = require('react')
    const {
      SettingsFormModel,
      settingsNumberField,
      SettingsForm,
      SettingsValueField,
    } = require('@deepseek-ai/dsh-client-ui-primitives/client')

    const NS = 'kingdeeKnowledge'
    const ENTRY_ID = 'kingdee-knowledge'
    const PKG_NAME = 'dsh-kingdee-knowledge'
    const FIELDS = ['defaultProductId', 'cacheTtlS', 'readMaxChars']

    const zh = {
      description: '配置金蝶云社区检索的默认产品线、内存缓存时长与全文截断上限。',
      defaultProductId: '默认产品线编号',
      defaultProductIdHint: '93 星空旗舰版（默认）、87 苍穹、1 星空企业版/标准版、2 星空二开问答、0 不过滤。',
      cacheTtlS: '内存缓存时长（秒）',
      cacheTtlSHint: '同关键词与帖子读取的内存缓存有效期，0 表示关闭缓存，默认 120。',
      readMaxChars: '全文截断上限（字符）',
      readMaxCharsHint: '单篇 kingdee_read 返回体超过该字符数时截断尾部，默认 16000。',
      overridden: '已覆盖', reset: '恢复默认', readOnly: '当前部署为只读。',
      unavailable: '插件未加载，暂时无法配置。', save: '保存', saving: '保存中…',
      saveFailed: '保存失败，请检查输入值。', invalidNumber: '请输入有效数字，或留空恢复默认。',
    }
    const en = {
      description: 'Configure default Kingdee product line, in-memory cache TTL, and read truncation cap.',
      defaultProductId: 'Default product ID',
      defaultProductIdHint: '93 Galaxy Flagship (default), 87 Cosmic, 1 Galaxy Enterprise/Standard, 2 Dev Q&A, 0 Unfiltered.',
      cacheTtlS: 'In-memory cache TTL (seconds)',
      cacheTtlSHint: 'Cache lifetime for repeated searches and reads; 0 disables caching (default 120).',
      readMaxChars: 'Read max chars',
      readMaxCharsHint: 'Truncate kingdee_read payload beyond this character count (default 16000).',
      overridden: 'Overridden', reset: 'Reset to default', readOnly: 'Settings are read-only.',
      unavailable: 'Plugin is not loaded and cannot be configured right now.', save: 'Save', saving: 'Saving…',
      saveFailed: 'Failed to save values; please check your input.', invalidNumber: 'Enter a valid number or leave blank for default.',
    }

    function ConfigCard(props) {
      const { t, edit, resetField } = props
      const state = props.useKingdeeConfig(s => s)
      const onEdit = useCallback(k => v => edit(k, v), [edit])
      const onReset = useCallback(k => () => resetField(k), [resetField])
      if (props.view === 'summary') return t('description')
      const labels = { unavailable: t('unavailable'), readOnly: t('readOnly'), saveFailed: t('saveFailed'), save: t('save'), saving: t('saving') }
      return jsxs(SettingsForm, {
        labels, state, onSave: props.save, onDiscard: props.discard,
        children: FIELDS.map(k => jsx(SettingsValueField, {
          id: `plugin-config-kingdee-${k}`, label: t(k), hint: t(`${k}Hint`),
          overriddenLabel: t('overridden'), resetLabel: t('reset'), invalidLabel: t('invalidNumber'),
          numeric: true, disabled: !state.writable, ...state[k],
          onEdit: onEdit(k), onReset: onReset(k),
        }, k)),
      })
    }

    exports.inject = ['slots', 'locale', 'configForms']
    exports.apply = function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'kingdee-knowledge: locales')
      const form = new SettingsFormModel(ctx.configForms.get(ENTRY_ID), FIELDS.map(k => settingsNumberField(k)))
      const store = form.bind(() => ({
        ...form.shell(),
        defaultProductId: form.field('defaultProductId'),
        cacheTtlS: form.field('cacheTtlS'),
        readMaxChars: form.field('readMaxChars'),
      }))
      ctx.effect(() => () => form.dispose(), 'kingdee-knowledge: form')
      ctx.effect(() => ctx.configForms.whileServed([ENTRY_ID], () => ctx.slots.inject('plugins.bundle.config', () =>
        ctx.slots.register({
          name: 'plugins.bundle.config', key: PKG_NAME, locale: NS,
          inject: () => ({ hooks: { kingdeeConfig: store }, ...form.actions() }),
        }, ConfigCard)
      )), 'kingdee-knowledge: config slot')
    }
    return module.exports
  },
})

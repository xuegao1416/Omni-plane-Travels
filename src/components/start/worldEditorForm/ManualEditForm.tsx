import type { ReactNode } from 'react';
import type { FormState } from './types';
import { formatEraChangesText,inferWorldClockConfig,parseEraChangesText,type WorldClockConfig,type WorldClockDate } from '../../../time/worldClock';
import { ALL_WORLD_ICONS } from '@/components/shared/worldIcons';
import ModuleSelector from '../ModuleSelector';
import { StatModuleEditor } from '../moduleEditors/StatModuleEditor';
import { ProgressionModuleEditor } from '../moduleEditors/ProgressionModuleEditor';
import { SurvivalModuleEditor } from '../moduleEditors/SurvivalModuleEditor';
import { BusinessModuleEditor } from '../moduleEditors/BusinessModuleEditor';
import { TalentModuleEditor } from '../moduleEditors/TalentModuleEditor';
import { ProfessionModuleEditor } from '../moduleEditors/ProfessionModuleEditor';
import CombatModuleEditor from '../moduleEditors/CombatModuleEditor';
import { DiceModuleEditor } from '../moduleEditors/DiceModuleEditor';
import {
X,ScrollText,Swords,DollarSign,Flag,User,Sparkles,BarChart3,Map,BookMarked,Loader,CalendarDays,
} from 'lucide-react';

export type ManualEditSection = 'seed' | 'geography' | 'history' | 'characters' | 'narrative' | 'modules';

interface ManualEditFormProps {
  form: FormState;
  update: (patch: Partial<FormState>) => void;
  selectedModules: Set<string>;
  onToggleModule: (id: string) => void;
  disabledByConflict: Set<string>;
  updateModuleData: (idx: number, data: Record<string, unknown>) => void;
  onTalentAiGenerate: (catIdx: number, count: number) => void;
  isGeneratingTalent: boolean;
  onModuleAiFill: (moduleId: string) => void;
  generatingModule: string | null;
  onOpenProfessionLibrary?: () => void;
  /** 「世界地图」模块在模块数据列表里的一行概况（入口在 WorldEditorForm 的「世界地图」一栏）。 */
  mapSummary?: ReactNode;
  addFaction: () => void;
  removeFaction: (i: number) => void;
  updateFaction: (i: number, patch: Partial<FormState['factions'][0]>) => void;
  addNPC: () => void;
  removeNPC: (i: number) => void;
  updateNPC: (i: number, patch: Partial<FormState['presetNPCs'][0]>) => void;
  addLocation: () => void;
  removeLocation: (i: number) => void;
  updateLocation: (i: number, patch: Partial<FormState['locations'][0]>) => void;
  sections?: ManualEditSection[];
}

export function ManualEditForm({
  form, update, selectedModules, onToggleModule, disabledByConflict,
  updateModuleData, onTalentAiGenerate, isGeneratingTalent, onModuleAiFill, generatingModule, onOpenProfessionLibrary, mapSummary,
  addFaction, removeFaction, updateFaction, addNPC, removeNPC, updateNPC, addLocation, removeLocation, updateLocation,
  sections,
}: ManualEditFormProps) {
  const sectionEnabled = (section: ManualEditSection) => !sections || sections.includes(section);
  const timeSystem = inferWorldClockConfig({
    calendar: form.calendar,
    startTime: form.startTime,
    timeSpeed: form.timeSpeed,
    timePeriod: form.timePeriod,
    timeSystem: form.timeSystem,
  });
  const updateTimeSystem = (patch: Partial<WorldClockConfig>) => update({ timeSystem: { ...timeSystem, ...patch } });
  const updateStart = (patch: Partial<WorldClockDate>) => updateTimeSystem({ start: { ...timeSystem.start, ...patch } });
  const updateLegacyCalendar = (calendar: string) => {
    const inferred = inferWorldClockConfig({ calendar, startTime: form.startTime, timeSpeed: form.timeSpeed, timePeriod: form.timePeriod });
    update({ calendar, timeSystem: { ...timeSystem, mode: inferred.mode, calendarName: inferred.calendarName, eraName: inferred.eraName } });
  };
  const updateLegacyStartTime = (startTime: string) => {
    const inferred = inferWorldClockConfig({ calendar: form.calendar, startTime, timeSpeed: form.timeSpeed, timePeriod: form.timePeriod });
    update({ startTime, timeSystem: { ...timeSystem, start: inferred.start } });
  };
  const updateLegacyTimeSpeed = (timeSpeed: string) => {
    const inferred = inferWorldClockConfig({ timeSpeed });
    update({ timeSpeed, timeSystem: { ...timeSystem, defaultTurnMinutes: inferred.defaultTurnMinutes } });
  };
  const eraText = formatEraChangesText(timeSystem.eras);
  const monthText = Array.isArray(timeSystem.months)
    ? timeSystem.months.map(month => `${month.name}:${month.days}`).join(', ')
    : '';
  const parseMonths = (value: string) => value.split(/[,，\n]/).map((item, index) => {
    const [name, days] = item.split(/[:：]/);
    const parsedDays = Number(days);
    return { name: (name || `第${index + 1}月`).trim(), days: Number.isFinite(parsedDays) && parsedDays > 0 ? Math.trunc(parsedDays) : 30 };
  }).filter(month => month.name);

  return (
    <>
      {/* 基本信息 */}
      {sectionEnabled('seed') && <div className="world-form-section"><h4><BarChart3 size={15} style={{ marginRight: 4, flexShrink: 0 }} /> 基本信息</h4>
        <div className="world-form-group"><label>世界名称 *</label><input type="text" value={form.name} onChange={e => update({ name: e.target.value })} placeholder="给你的世界起个名字..." /></div>
        <div className="world-form-group"><label>简介</label><textarea value={form.description} onChange={e => update({ description: e.target.value })} placeholder="一句话描述这个世界（展示在卡片上）" rows={2} /></div>
        <div className="world-form-row">
          <div className="world-form-group"><label>图标</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 6, maxHeight: 120, overflowY: 'auto' }}>
              {ALL_WORLD_ICONS.map(({ name, icon: Icon }) => (
                <button key={name} type="button" onClick={() => update({ icon: name })} style={{ width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', border: form.icon === name ? '2px solid var(--accent)' : '1px solid var(--border)', borderRadius: 4, background: form.icon === name ? 'var(--accent-dim)' : 'transparent', color: form.icon === name ? 'var(--accent)' : 'var(--text-muted)', cursor: 'pointer' }} title={name}><Icon size={16} /></button>
              ))}
            </div>
          </div>
          <div className="world-form-group"><label>主题色</label><input type="color" value={form.coverColor} onChange={e => update({ coverColor: e.target.value })} /></div>
          <div className="world-form-group"><label>难度</label><select value={form.difficulty} onChange={e => update({ difficulty: e.target.value })} style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 6, padding: '8px', color: 'var(--text-primary)' }}><option value="easy">● 简单</option><option value="medium">● 中等</option><option value="hard">● 困难</option></select></div>
        </div>
        <div className="world-form-group"><label>标签 (逗号分隔)</label><input type="text" value={form.tags} onChange={e => update({ tags: e.target.value })} placeholder="科幻, 冒险, 开放世界" /></div>
      </div>}

      {/* 世界设定 */}
      {sectionEnabled('geography') && <div className="world-form-section"><h4><ScrollText size={15} style={{ marginRight: 4, flexShrink: 0 }} /> 世界设定</h4>
        <div className="world-form-group"><label>世界观概述</label><textarea value={form.overview} onChange={e => update({ overview: e.target.value })} placeholder="2-3段沉浸式世界观描述..." rows={5} /></div>
        <div className="world-form-row three">
          <div className="world-form-group"><label>时间背景</label><input type="text" value={form.timePeriod} onChange={e => update({ timePeriod: e.target.value })} placeholder="1990年春" /></div>
          <div className="world-form-group"><label>地理位置</label><input type="text" value={form.location} onChange={e => update({ location: e.target.value })} placeholder="东北工业城市" /></div>
          <div className="world-form-group"><label>氛围</label><input type="text" value={form.atmosphere} onChange={e => update({ atmosphere: e.target.value })} placeholder="温暖怀旧" /></div>
        </div>
      </div>}

      {/* 地理区域 */}
      {sectionEnabled('geography') && <div className="world-form-section"><h4><Map size={15} style={{ marginRight: 4, flexShrink: 0 }} /> 地理区域</h4>
        <p style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)', marginBottom: 8 }}>定义世界中的关键区域/地点（对应世界书的 lore 条目）</p>
        <div className="world-dynamic-list">
          {form.locations.map((loc, i) => (
            <div key={i} className="world-dynamic-item">
              <button className="remove-btn" onClick={() => removeLocation(i)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}><X size={14} /></button>
              <div className="world-form-row" style={{ marginBottom: 0 }}>
                <div className="world-form-group" style={{ marginBottom: 0 }}><label>区域名称</label><input type="text" value={loc.name} onChange={e => updateLocation(i, { name: e.target.value })} placeholder="东域·天剑城" /></div>
                <div className="world-form-group" style={{ marginBottom: 0 }}><label>描述</label><input type="text" value={loc.description} onChange={e => updateLocation(i, { description: e.target.value })} placeholder="灵气充沛的修仙重地..." /></div>
              </div>
            </div>
          ))}
        </div>
        <button className="btn-ghost" onClick={addLocation} style={{ marginTop: 8, fontSize: 'var(--font-size-base)' }}>+ 添加区域</button>
      </div>}

      {sectionEnabled('geography') && <div className="world-form-section"><h4>物品档案</h4>
        <div className="world-dynamic-list">
          {(form.items ?? []).map((item, i) => <div key={i} className="world-dynamic-item">
            <button type="button" className="remove-btn" aria-label={`删除物品 ${item.name}`} onClick={() => update({ items: form.items.filter((_, index) => index !== i) })}><X size={14} /></button>
            <div className="world-form-group"><label>物品名称</label><input value={item.name} onChange={e => update({ items: form.items.map((value, index) => index === i ? { ...value, name: e.target.value } : value) })} /></div>
            <div className="world-form-group"><label>用途与设定</label><textarea rows={3} value={item.description} onChange={e => update({ items: form.items.map((value, index) => index === i ? { ...value, description: e.target.value } : value) })} /></div>
          </div>)}
        </div>
        <button type="button" className="btn-ghost" onClick={() => update({ items: [...(form.items ?? []), { name: '', description: '' }] })}>+ 添加物品</button>
      </div>}

      {/* 文化风俗 */}
      {sectionEnabled('geography') && <div className="world-form-section"><h4><BookMarked size={15} style={{ marginRight: 4, flexShrink: 0 }} /> 文化风俗</h4>
        <div className="world-form-group"><label>文化描述</label><textarea value={form.culture} onChange={e => update({ culture: e.target.value })} placeholder="描述这个世界的信仰、习俗、禁忌、语言特色..." rows={3} /></div>
      </div>}

      {/* 世界规则 */}
      {sectionEnabled('geography') && <div className="world-form-section"><h4><Swords size={15} style={{ marginRight: 4, flexShrink: 0 }} /> 世界规则</h4>
        <div className="world-form-row">
          <div className="world-form-group"><label>力量体系</label><textarea value={form.powerSystem} onChange={e => update({ powerSystem: e.target.value })} placeholder="魔法/科技/武道..." rows={2} /></div>
          <div className="world-form-group"><label>社会结构</label><textarea value={form.socialStructure} onChange={e => update({ socialStructure: e.target.value })} placeholder="封建王国/星际联邦..." rows={2} /></div>
        </div>
        <div className="world-form-group"><label>特殊规则 (每行一条)</label><textarea value={form.specialRules} onChange={e => update({ specialRules: e.target.value })} placeholder="角色可能死亡&#10;无魔法系统" rows={2} /></div>
      </div>}

      {/* 经济 & 时间 */}
      {sectionEnabled('history') && <div className="world-form-section"><h4><DollarSign size={15} style={{ marginRight: 4, flexShrink: 0 }} /> 经济 & 时间</h4>
        <div className="world-form-row three">
          <div className="world-form-group"><label>货币名称</label><input type="text" value={form.currencyName} onChange={e => update({ currencyName: e.target.value })} placeholder="人民币" /></div>
          <div className="world-form-group"><label>货币符号</label><input type="text" value={form.currencySymbol} onChange={e => update({ currencySymbol: e.target.value })} placeholder="¥" /></div>
          <div className="world-form-group"><label>物价水平</label><input type="text" value={form.priceLevel} onChange={e => update({ priceLevel: e.target.value })} placeholder="1990年物价" /></div>
        </div>
        <div className="world-form-group"><label>货币说明</label><input type="text" value={form.currencyDesc} onChange={e => update({ currencyDesc: e.target.value })} placeholder="简要说明" /></div>
        <div className="world-form-row three">
          <div className="world-form-group"><label>纪年方式</label><input type="text" value={form.calendar} onChange={e => updateLegacyCalendar(e.target.value)} placeholder="公历" /></div>
          <div className="world-form-group"><label>开始时间</label><input type="text" value={form.startTime} onChange={e => updateLegacyStartTime(e.target.value)} placeholder="1990年3月15日" /></div>
          <div className="world-form-group"><label>时间流速</label><input type="text" value={form.timeSpeed} onChange={e => updateLegacyTimeSpeed(e.target.value)} placeholder="与现实同步" /></div>
        </div>
        <details style={{ marginTop: 10 }}>
          <summary style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer', color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)' }}><CalendarDays size={14} /> 高级历法（普通玩家无需设置）</summary>
          <div style={{ marginTop: 10, padding: 10, background: 'var(--bg-secondary)', borderRadius: 8, border: '1px solid var(--border)' }}>
            <div className="world-form-row three">
              <div className="world-form-group"><label>历法类型</label><select value={timeSystem.mode || 'gregorian'} onChange={e => updateTimeSystem({ mode: e.target.value as WorldClockConfig['mode'] })}><option value="gregorian">公历</option><option value="custom">自定义</option><option value="relative">相对/旅历</option></select></div>
              <div className="world-form-group"><label>历法名称</label><input value={timeSystem.calendarName || ''} onChange={e => updateTimeSystem({ calendarName: e.target.value })} placeholder="旅历 / 江湖历" /></div>
              <div className="world-form-group"><label>纪元名称</label><input value={timeSystem.eraName || ''} onChange={e => updateTimeSystem({ eraName: e.target.value })} placeholder="第七纪元" /></div>
            </div>
            <div className="world-form-row three">
              <div className="world-form-group"><label>起始年份</label><input type="number" min={1} value={timeSystem.start.year} onChange={e => updateStart({ year: Number(e.target.value) })} /></div>
              <div className="world-form-group"><label>起始月份</label><input type="number" min={1} max={timeSystem.months.length || 12} value={timeSystem.start.month} onChange={e => updateStart({ month: Number(e.target.value) })} /></div>
              <div className="world-form-group"><label>起始日期</label><input type="number" min={1} max={400} value={timeSystem.start.day} onChange={e => updateStart({ day: Number(e.target.value) })} /></div>
            </div>
            <div className="world-form-row three">
              <div className="world-form-group"><label>起始时刻</label><div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><input aria-label="起始小时" type="number" min={0} max={23} value={timeSystem.start.hour} onChange={e => updateStart({ hour: Number(e.target.value) })} /><span>:</span><input aria-label="起始分钟" type="number" min={0} max={59} value={timeSystem.start.minute} onChange={e => updateStart({ minute: Number(e.target.value) })} /></div></div>
              <div className="world-form-group"><label>默认回合分钟</label><input type="number" min={1} max={1440} value={timeSystem.defaultTurnMinutes ?? 30} onChange={e => updateTimeSystem({ defaultTurnMinutes: Number(e.target.value) })} /></div>
              <div className="world-form-group"><label>星期名称（逗号分隔）</label><input value={Array.isArray(timeSystem.weekdays) ? timeSystem.weekdays.join(', ') : ''} onChange={e => updateTimeSystem({ weekdays: e.target.value.split(/[,，]/).map(item => item.trim()).filter(Boolean) })} placeholder="星期日, 星期一, ..." /></div>
            </div>
            <div className="world-form-group"><label>月份与天数（名称:天数，逗号分隔）</label><input value={monthText} onChange={e => updateTimeSystem({ months: parseMonths(e.target.value) })} placeholder="春月:30, 夏月:30, 秋月:30, 冬月:30" /></div>
            {/* 失焦时再解析：输入到一半（如「9:」）时不能把内容清掉。 */}
            {timeSystem.mode === 'custom' && <div className="world-form-group"><label>年号更替（起始年份:年号，逗号分隔）</label><input key={eraText} defaultValue={eraText} onBlur={e => updateTimeSystem({ eras: parseEraChangesText(e.target.value) })} placeholder="9:绍圣, 12:元符" /></div>}
          </div>
        </details>
      </div>}

      {/* 势力 */}
      {sectionEnabled('history') && <div className="world-form-section"><h4><Flag size={15} style={{ marginRight: 4, flexShrink: 0 }} /> 势力</h4>
        <div className="world-dynamic-list">
          {form.factions.map((f, i) => (
            <div key={i} className="world-dynamic-item">
              <button className="remove-btn" onClick={() => removeFaction(i)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}><X size={14} /></button>
              <div className="world-form-row three" style={{ marginBottom: 0 }}>
                <div className="world-form-group" style={{ marginBottom: 0 }}><label>名称</label><input type="text" value={f.name} onChange={e => updateFaction(i, { name: e.target.value })} placeholder="势力名称" /></div>
                <div className="world-form-group" style={{ marginBottom: 0 }}><label>立场</label><select value={f.alignment} onChange={e => updateFaction(i, { alignment: e.target.value })} style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 6, padding: '8px', color: 'var(--text-primary)' }}><option value="友善">友善</option><option value="中立">中立</option><option value="敌对">敌对</option></select></div>
                <div className="world-form-group" style={{ marginBottom: 0 }}><label>描述</label><input type="text" value={f.description} onChange={e => updateFaction(i, { description: e.target.value })} placeholder="简要描述" /></div>
              </div>
            </div>
          ))}
        </div>
        <button className="btn-ghost" onClick={addFaction} style={{ marginTop: 8, fontSize: 'var(--font-size-base)' }}>+ 添加势力</button>
      </div>}

      {/* 预设NPC */}
      {sectionEnabled('characters') && <div className="world-form-section"><h4><User size={15} style={{ marginRight: 4, flexShrink: 0 }} /> 预设NPC</h4>
        <div className="world-dynamic-list">
          {form.presetNPCs.map((n, i) => (
            <div key={i} className="world-dynamic-item">
              <button className="remove-btn" onClick={() => removeNPC(i)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}><X size={14} /></button>
              <div className="world-form-row" style={{ marginBottom: 0 }}>
                <div className="world-form-group" style={{ marginBottom: 0 }}><label>姓名</label><input type="text" value={n.name} onChange={e => updateNPC(i, { name: e.target.value })} placeholder="NPC姓名" /></div>
                <div className="world-form-group" style={{ marginBottom: 0 }}><label>角色定位</label><input type="text" value={n.role} onChange={e => updateNPC(i, { role: e.target.value })} placeholder="邻居大婶" /></div>
              </div>
              <div className="world-form-row" style={{ marginBottom: 0, marginTop: 6 }}>
                <div className="world-form-group" style={{ marginBottom: 0 }}><label>简介</label><input type="text" value={n.description} onChange={e => updateNPC(i, { description: e.target.value })} placeholder="1-2句简介" /></div>
                <div className="world-form-group" style={{ marginBottom: 0 }}><label>性格</label><input type="text" value={n.personality} onChange={e => updateNPC(i, { personality: e.target.value })} placeholder="热心肠、爱八卦" /></div>
              </div>
            </div>
          ))}
        </div>
        <button className="btn-ghost" onClick={addNPC} style={{ marginTop: 8, fontSize: 'var(--font-size-base)' }}>+ 添加NPC</button>
      </div>}

      {/* 核心特色 */}
      {sectionEnabled('narrative') && <div className="world-form-section"><h4><Sparkles size={15} style={{ marginRight: 4, flexShrink: 0 }} /> 核心特色</h4>
        <div className="world-form-group"><label>特色 (逗号分隔)</label><input type="text" value={form.highlights} onChange={e => update({ highlights: e.target.value })} placeholder="日常生活, 温情互动, 怀旧氛围" /></div>
      </div>}

      {/* 系统模块 */}
      {sectionEnabled('seed') && <div className="world-form-section"><h4><BarChart3 size={15} style={{ marginRight: 4, flexShrink: 0 }} /> 系统模块</h4>
        <ModuleSelector selected={selectedModules} onToggle={onToggleModule} disabledByConflict={disabledByConflict} />
      </div>}

      {/* 模块数据编辑 */}
      {sectionEnabled('modules') && form.modules && form.modules.length > 0 && (
        <div className="world-form-section"><h4><BarChart3 size={15} style={{ marginRight: 4, flexShrink: 0 }} /> 模块数据</h4>
          <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)', marginBottom: 10 }}>编辑各模块的初始数据（AI已生成，可手动调整）</p>
          {form.modules.map((mod, modIdx) => {
            if (!mod.enabled) return null;
            const modData = mod.moduleConfig;
            return (
              <div key={mod.moduleId} style={{ marginBottom: 16, padding: '10px', background: 'var(--bg-secondary)', borderRadius: 8, border: '1px solid var(--border)' }}>
                <div style={{ fontWeight: 600, fontSize: 'var(--font-size-sm)', marginBottom: 8, color: 'var(--accent)' }}>{mod.name}</div>
                {mod.moduleId === 'stat' && modData && <StatModuleEditor data={modData as any} onChange={(d) => updateModuleData(modIdx, d as unknown as Record<string, unknown>)} />}
                {mod.moduleId === 'progression' && modData && <ProgressionModuleEditor data={modData as any} onChange={(d) => updateModuleData(modIdx, d as unknown as Record<string, unknown>)} />}
                {mod.moduleId === 'survival' && modData && <SurvivalModuleEditor data={modData as any} onChange={(d) => updateModuleData(modIdx, d)} />}
                {mod.moduleId === 'business' && modData && <BusinessModuleEditor data={modData as any} onChange={(d) => updateModuleData(modIdx, d)} />}
                {mod.moduleId === 'dice' && <DiceModuleEditor data={(modData as any) || {}} onChange={(d) => updateModuleData(modIdx, d as unknown as Record<string, unknown>)} />}
                {mod.moduleId === 'talent' && <TalentModuleEditor data={(modData as any) || { categories: [] }} onChange={(d) => updateModuleData(modIdx, d)} onAiGenerate={onTalentAiGenerate} isGenerating={isGeneratingTalent} />}
                {mod.moduleId === 'profession' && <ProfessionModuleEditor data={(modData as any) || { packIds: [] }} onChange={(d) => updateModuleData(modIdx, d)} onOpenLibrary={onOpenProfessionLibrary} />}
                {mod.moduleId === 'combat' && <CombatModuleEditor data={(modData as any) || { rulesetId: 'narrative' }} onChange={(d) => updateModuleData(modIdx, d as unknown as Record<string, unknown>)} />}
                {mod.moduleId === 'map' && mapSummary}
                {!modData && mod.moduleId !== 'dice' && mod.moduleId !== 'talent' && mod.moduleId !== 'profession' && mod.moduleId !== 'map' && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)' }}>暂无数据</span>
                    <button className="btn-ghost" onClick={() => onModuleAiFill(mod.moduleId)} disabled={generatingModule === mod.moduleId} style={{ fontSize: 'var(--font-size-xs)', padding: '3px 10px', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      {generatingModule === mod.moduleId ? <><Loader size={11} className="animate-spin" /> 生成中</> : <><Sparkles size={11} /> AI 补全</>}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

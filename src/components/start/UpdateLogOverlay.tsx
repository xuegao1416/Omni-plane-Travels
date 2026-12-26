import { useEffect,useState } from 'react';
import { Megaphone } from 'lucide-react';
import PlaneDialog from './orrery/PlaneDialog';
import { APP_VERSION } from '../../config/version';
import { trySetItem } from '../../storage/safeStorage';

const UPDATE_LOG_STORAGE_KEY = `omni.update-notice.${APP_VERSION}.seen`;

const ITEMS: Array<[string, string]> = [
  ['两个新世界', '《战锤40K》和《凡人修仙传》排在大厅最前。战锤有十二条专属道途与两张舆图，修仙有人界、灵界双舆图与十二道途。'],
  ['星舰大圣堂', '黑夜主题的首页与大厅重做为 3D 实时场景，和晨雾琉璃共用渲染与画质分档。'],
  ['时间线开局', '战锤40K 创角时可从四个纪元中选择，历法、降临地点和世界局势随之变化。'],
  ['地图', '城内街区与周边小地点有了局部地图；科幻星图换成极坐标星盘。'],
  ['世界书', '新增扫描预算、递归与冷却时序、更多注入位置；可挂载附加世界书并查看命中记录。'],
  ['记忆与时钟', '记忆检索改到正文之前，问起旧事更容易召回；世界时钟跟着正文走；记忆检查点不再重复保存原文。'],
  ['能力与战斗', '通用天赋和战斗技能结算修复，自制玩法模块与武侠图形战斗打通。'],
  ['小说拆解', '处理大部头时分段存储，浏览器卡顿减轻。'],
  ['创意工坊', '移除冒险包和视觉主题两种类型。'],
];

export default function UpdateLogOverlay() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (window.localStorage.getItem(UPDATE_LOG_STORAGE_KEY) !== 'true') setOpen(true);
  }, []);

  const dismiss = () => {
    // 已读标记属于尽力而为：存储写不进去也不该让这个动作直接失败。
    trySetItem(UPDATE_LOG_STORAGE_KEY, 'true');
    setOpen(false);
  };

  return (
    <>
      <button type="button" className="pl-chip" onClick={event => { event.stopPropagation(); setOpen(true); }}>
        <Megaphone size={14} aria-hidden="true" />更新日志
      </button>
      {open && (
        <PlaneDialog
          titleId="pl-update-log-title"
          kicker="版本更新"
          title={`${APP_VERSION} 更新日志`}
          onClose={dismiss}
          size="md"
          footer={<button type="button" className="pl-button pl-button--primary" onClick={dismiss}>知道了，继续使用</button>}
        >
          <p className="pl-lead">3.1.0 新增两个内置世界和多纪元时间线，黑夜主题换了新场景，地图、世界书与记忆系统也做了升级。</p>
          <ul className="pl-changelog">
            {ITEMS.map(([name, text]) => <li key={name}><strong>{name}</strong><span>{text}</span></li>)}
          </ul>
          <p className="pl-note">3.0.0 的存档可以直接读取。3.1.0 写出的存档不要拿回 3.0.0 读取，旧版本回滚时会丢失记忆账本；请先把桌面端与安卓端升级到 3.1.0 再导入存档。</p>
        </PlaneDialog>
      )}
    </>
  );
}

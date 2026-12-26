export interface CreationStepLayout {
  labels: string[];
  professionStep: number;
  loadoutStep: number;
  timelineStep: number;
  historyStep: number;
  confirmStep: number;
}

export function getCreationStepLayout(hasProfession: boolean, hasTimeline = false): CreationStepLayout {
  if (hasProfession && hasTimeline) {
    return {
      labels: ['降临身份', '职业与先天天赋', '行囊与同行者', '时间线抉择', '前尘编年', '启程契约'],
      professionStep: 2,
      loadoutStep: 3,
      timelineStep: 4,
      historyStep: 5,
      confirmStep: 6,
    };
  }
  if (hasProfession) {
    return {
      labels: ['降临身份', '职业与先天天赋', '行囊与同行者', '前尘编年', '启程契约'],
      professionStep: 2,
      loadoutStep: 3,
      timelineStep: -1,
      historyStep: 4,
      confirmStep: 5,
    };
  }
  if (hasTimeline) {
    return {
      labels: ['降临身份', '行囊与同行者', '时间线抉择', '前尘编年', '启程契约'],
      professionStep: -1,
      loadoutStep: 2,
      timelineStep: 3,
      historyStep: 4,
      confirmStep: 5,
    };
  }
  return {
    labels: ['降临身份', '行囊与同行者', '前尘编年', '启程契约'],
    professionStep: -1,
    loadoutStep: 2,
    timelineStep: -1,
    historyStep: 3,
    confirmStep: 4,
  };
}

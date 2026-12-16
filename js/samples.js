// Built-in sample custom levels, shown in the Custom levels section so there
// is something to play (and copy into the editor) without importing a file.
// Same level shape as js/custom.js; ids are stable so best results recorded
// under them survive updates. Samples are read-only in the UI: "Copy to my
// levels" clones one into the player's own library for editing.

export const SAMPLE_LEVELS = [
  {
    schemaVersion: 1,
    id: "sample-cone-slalom",
    name: "雪糕筒蛇形入库",
    description: "绕过雪糕筒，车头朝上停进两车之间的车位。",
    par: 2,
    map: {
      w: 34,
      h: 22,
      bg: "#474b52"
    },
    start: {
      x: 4,
      y: 16,
      angle: 0
    },
    target: {
      x: 29,
      y: 4.5,
      w: 5,
      h: 2.6,
      angle: -90,
      heading: -90
    },
    items: [
      {
        id: "sample-cone-slalom-item-1",
        type: "car",
        x: 26.2,
        y: 4.5,
        w: 4.38,
        h: 1.83,
        angle: -90,
        color: "#1565c0"
      },
      {
        id: "sample-cone-slalom-item-2",
        type: "car",
        x: 31.8,
        y: 4.5,
        w: 4.38,
        h: 1.83,
        angle: -90,
        color: "#c62828"
      },
      {
        id: "sample-cone-slalom-item-3",
        type: "cone",
        x: 10,
        y: 11,
        w: 0.5,
        h: 0.5,
        angle: 0,
        color: "#e65100"
      },
      {
        id: "sample-cone-slalom-item-4",
        type: "cone",
        x: 13,
        y: 14,
        w: 0.5,
        h: 0.5,
        angle: 0,
        color: "#e65100"
      },
      {
        id: "sample-cone-slalom-item-5",
        type: "cone",
        x: 16,
        y: 11,
        w: 0.5,
        h: 0.5,
        angle: 0,
        color: "#e65100"
      },
      {
        id: "sample-cone-slalom-item-6",
        type: "cone",
        x: 19,
        y: 14,
        w: 0.5,
        h: 0.5,
        angle: 0,
        color: "#e65100"
      },
      {
        id: "sample-cone-slalom-item-7",
        type: "cone",
        x: 22,
        y: 11,
        w: 0.5,
        h: 0.5,
        angle: 0,
        color: "#e65100"
      },
      {
        id: "sample-cone-slalom-item-8",
        type: "barrier",
        x: 12,
        y: 19,
        w: 2,
        h: 0.35,
        angle: 0,
        color: "#f9a825"
      },
      {
        id: "sample-cone-slalom-item-9",
        type: "tree",
        x: 7,
        y: 4,
        w: 2.2,
        h: 2.2,
        angle: 0,
        color: "#2e7d32"
      },
      {
        id: "sample-cone-slalom-item-10",
        type: "hedge",
        x: 17,
        y: 3.5,
        w: 6,
        h: 1,
        angle: 0,
        color: "#2f5d27"
      },
      {
        id: "sample-cone-slalom-item-11",
        type: "wall",
        x: 8,
        y: 20.5,
        w: 8,
        h: 0.4,
        angle: 0,
        color: "#7a7d82"
      }
    ],
    createdAt: "2026-12-16T01:22:23.093Z",
    updatedAt: "2026-12-16T01:22:23.093Z"
  },
  {
    schemaVersion: 1,
    id: "sample-narrow-parallel",
    name: "窄巷侧方停车",
    description: "路边只剩一个车位，倒进去，车头朝右。",
    par: 1,
    map: {
      w: 40,
      h: 16,
      bg: "#3d4147"
    },
    start: {
      x: 5,
      y: 8,
      angle: 0
    },
    target: {
      x: 28,
      y: 12.2,
      w: 6.4,
      h: 2.3,
      angle: 0,
      heading: 0
    },
    items: [
      {
        id: "sample-narrow-parallel-item-1",
        type: "car",
        x: 22.5,
        y: 12.2,
        w: 4.38,
        h: 1.83,
        angle: 0,
        color: "#37474f"
      },
      {
        id: "sample-narrow-parallel-item-2",
        type: "car",
        x: 33.5,
        y: 12.2,
        w: 4.38,
        h: 1.83,
        angle: 0,
        color: "#00838f"
      },
      {
        id: "sample-narrow-parallel-item-3",
        type: "car",
        x: 10,
        y: 3.8,
        w: 4.38,
        h: 1.83,
        angle: 180,
        color: "#6d4c41"
      },
      {
        id: "sample-narrow-parallel-item-4",
        type: "car",
        x: 20,
        y: 3.8,
        w: 4.38,
        h: 1.83,
        angle: 180,
        color: "#8d939a"
      },
      {
        id: "sample-narrow-parallel-item-5",
        type: "car",
        x: 32,
        y: 3.8,
        w: 4.38,
        h: 1.83,
        angle: 180,
        color: "#ad1457"
      },
      {
        id: "sample-narrow-parallel-item-6",
        type: "wall",
        x: 20,
        y: 0.2,
        w: 40,
        h: 0.4,
        angle: 0,
        color: "#7a7d82"
      },
      {
        id: "sample-narrow-parallel-item-7",
        type: "wall",
        x: 20,
        y: 15.8,
        w: 40,
        h: 0.4,
        angle: 0,
        color: "#7a7d82"
      },
      {
        id: "sample-narrow-parallel-item-8",
        type: "tree",
        x: 15,
        y: 1.2,
        w: 2.2,
        h: 2.2,
        angle: 0,
        color: "#2e7d32"
      },
      {
        id: "sample-narrow-parallel-item-9",
        type: "tree",
        x: 26,
        y: 14.8,
        w: 2.2,
        h: 2.2,
        angle: 0,
        color: "#2e7d32"
      },
      {
        id: "sample-narrow-parallel-item-10",
        type: "cone",
        x: 17,
        y: 8.5,
        w: 0.5,
        h: 0.5,
        angle: 0,
        color: "#e65100"
      }
    ],
    createdAt: "2026-12-16T01:22:23.098Z",
    updatedAt: "2026-12-16T01:22:23.098Z"
  },
  {
    schemaVersion: 1,
    id: "sample-45-bay",
    name: "45度斜列车位",
    description: "斜着停进45度车位，车头朝右上。",
    par: 1,
    map: {
      w: 36,
      h: 24,
      bg: "#474b52"
    },
    start: {
      x: 5,
      y: 18,
      angle: 0
    },
    target: {
      x: 28,
      y: 6,
      w: 5.2,
      h: 2.6,
      angle: -45,
      heading: -45
    },
    items: [
      {
        id: "sample-45-bay-item-1",
        type: "car",
        x: 29.91,
        y: 7.91,
        w: 4.38,
        h: 1.83,
        angle: -45,
        color: "#2e7d32"
      },
      {
        id: "sample-45-bay-item-2",
        type: "car",
        x: 26.09,
        y: 4.09,
        w: 4.38,
        h: 1.83,
        angle: -45,
        color: "#f9a825"
      },
      {
        id: "sample-45-bay-item-3",
        type: "cone",
        x: 12,
        y: 13,
        w: 0.5,
        h: 0.5,
        angle: 0,
        color: "#e65100"
      },
      {
        id: "sample-45-bay-item-4",
        type: "cone",
        x: 16,
        y: 15,
        w: 0.5,
        h: 0.5,
        angle: 0,
        color: "#e65100"
      },
      {
        id: "sample-45-bay-item-5",
        type: "cone",
        x: 20,
        y: 13,
        w: 0.5,
        h: 0.5,
        angle: 0,
        color: "#e65100"
      },
      {
        id: "sample-45-bay-item-6",
        type: "barrier",
        x: 14,
        y: 7,
        w: 2,
        h: 0.35,
        angle: 20,
        color: "#f9a825"
      },
      {
        id: "sample-45-bay-item-7",
        type: "tree",
        x: 8,
        y: 6,
        w: 2.2,
        h: 2.2,
        angle: 0,
        color: "#2e7d32"
      },
      {
        id: "sample-45-bay-item-8",
        type: "hedge",
        x: 24,
        y: 20,
        w: 7,
        h: 1,
        angle: 0,
        color: "#2f5d27"
      },
      {
        id: "sample-45-bay-item-9",
        type: "post",
        x: 22,
        y: 9,
        w: 0.35,
        h: 0.35,
        angle: 0,
        color: "#ffca28"
      },
      {
        id: "sample-45-bay-item-10",
        type: "island",
        x: 10,
        y: 21,
        w: 6,
        h: 2,
        angle: 0,
        color: "#5f8a43"
      }
    ],
    createdAt: "2026-12-16T01:22:23.099Z",
    updatedAt: "2026-12-16T01:22:23.099Z"
  }
];

/** Sample level by id, or null. */
export function getSampleLevel(id) {
  return SAMPLE_LEVELS.find((l) => l.id === id) || null;
}

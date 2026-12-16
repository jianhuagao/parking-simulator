// Built-in sample custom levels, shown in the Custom levels section so there
// is something to play (and copy into the editor) without importing a file.
// Same level shape as js/custom.js; ids are stable so best results recorded
// under them survive updates. Samples are read-only in the UI: "Copy to my
// levels" clones one into the player's own library for editing.

export const SAMPLE_LEVELS = [
  {
    "schemaVersion": 1,
    "id": "sample-user-1",
    "name": "自定义关卡 1",
    "description": "绕过雪糕筒和墙，车头朝下停进两车之间的车位。",
    "par": 1,
    "map": {
      "w": 34,
      "h": 22,
      "bg": "#474b52"
    },
    "start": {
      "x": 2.5,
      "y": 11.25,
      "angle": 0
    },
    "target": {
      "x": 23.25,
      "y": 4,
      "w": 5,
      "h": 2.6,
      "angle": 90,
      "heading": 90
    },
    "items": [
      {
        "id": "sample-user-1-item-1",
        "type": "car",
        "x": 20.5,
        "y": 4.25,
        "w": 4.38,
        "h": 1.83,
        "angle": -90,
        "color": "#1565c0"
      },
      {
        "id": "sample-user-1-item-2",
        "type": "car",
        "x": 26.5,
        "y": 3.75,
        "w": 4.38,
        "h": 1.83,
        "angle": -90,
        "color": "#c62828"
      },
      {
        "id": "sample-user-1-item-3",
        "type": "cone",
        "x": 12,
        "y": 6,
        "w": 0.5,
        "h": 0.5,
        "angle": 0,
        "color": "#e65100"
      },
      {
        "id": "sample-user-1-item-4",
        "type": "cone",
        "x": 14,
        "y": 6,
        "w": 0.5,
        "h": 0.5,
        "angle": 0,
        "color": "#e65100"
      },
      {
        "id": "sample-user-1-item-5",
        "type": "cone",
        "x": 16,
        "y": 6,
        "w": 0.5,
        "h": 0.5,
        "angle": 0,
        "color": "#e65100"
      },
      {
        "id": "sample-user-1-item-6",
        "type": "barrier",
        "x": 30.5,
        "y": 5.5,
        "w": 2,
        "h": 0.35,
        "angle": 45,
        "color": "#f9a825"
      },
      {
        "id": "sample-user-1-item-7",
        "type": "tree",
        "x": 8,
        "y": 4,
        "w": 2.2,
        "h": 2.2,
        "angle": 0,
        "color": "#2e7d32"
      },
      {
        "id": "sample-user-1-item-8",
        "type": "wall",
        "x": 10,
        "y": 18,
        "w": 4,
        "h": 0.4,
        "angle": 0,
        "color": "#7a7d82"
      },
      {
        "id": "sample-user-1-item-9",
        "type": "car",
        "x": 27.25,
        "y": 10.25,
        "w": 4.38,
        "h": 1.83,
        "angle": 0,
        "color": "#1565c0"
      },
      {
        "id": "sample-user-1-item-10",
        "type": "wall",
        "x": 20.5,
        "y": 10.75,
        "w": 4,
        "h": 0.4,
        "angle": 0,
        "color": "#7a7d82"
      },
      {
        "id": "sample-user-1-item-11",
        "type": "wall",
        "x": 21.75,
        "y": 9.5,
        "w": 4,
        "h": 0.4,
        "angle": 0,
        "color": "#7a7d82"
      }
    ]
  },
  {
    "schemaVersion": 1,
    "id": "sample-user-2",
    "name": "自定义关卡 2",
    "description": "穿过一排停放的车，车头朝上停进两车之间的车位。",
    "par": 1,
    "map": {
      "w": 34,
      "h": 22,
      "bg": "#474b52"
    },
    "start": {
      "x": 4,
      "y": 11,
      "angle": 0
    },
    "target": {
      "x": 29,
      "y": 4.5,
      "w": 5,
      "h": 2.6,
      "angle": -90,
      "heading": -90
    },
    "items": [
      {
        "id": "sample-user-2-item-1",
        "type": "car",
        "x": 26.5,
        "y": 4.5,
        "w": 4.38,
        "h": 1.83,
        "angle": -90,
        "color": "#1565c0"
      },
      {
        "id": "sample-user-2-item-2",
        "type": "car",
        "x": 31.7,
        "y": 4.5,
        "w": 4.38,
        "h": 1.83,
        "angle": -90,
        "color": "#c62828"
      },
      {
        "id": "sample-user-2-item-3",
        "type": "cone",
        "x": 12,
        "y": 6,
        "w": 0.5,
        "h": 0.5,
        "angle": 0,
        "color": "#e65100"
      },
      {
        "id": "sample-user-2-item-4",
        "type": "cone",
        "x": 14,
        "y": 6,
        "w": 0.5,
        "h": 0.5,
        "angle": 0,
        "color": "#e65100"
      },
      {
        "id": "sample-user-2-item-5",
        "type": "cone",
        "x": 16,
        "y": 6,
        "w": 0.5,
        "h": 0.5,
        "angle": 0,
        "color": "#e65100"
      },
      {
        "id": "sample-user-2-item-6",
        "type": "barrier",
        "x": 18,
        "y": 16,
        "w": 2,
        "h": 0.35,
        "angle": 0,
        "color": "#f9a825"
      },
      {
        "id": "sample-user-2-item-7",
        "type": "tree",
        "x": 8,
        "y": 4,
        "w": 2.2,
        "h": 2.2,
        "angle": 0,
        "color": "#2e7d32"
      },
      {
        "id": "sample-user-2-item-8",
        "type": "wall",
        "x": 10,
        "y": 18,
        "w": 4,
        "h": 0.4,
        "angle": 0,
        "color": "#7a7d82"
      },
      {
        "id": "sample-user-2-item-9",
        "type": "car",
        "x": 31,
        "y": 11.5,
        "w": 4.38,
        "h": 1.83,
        "angle": 0,
        "color": "#1565c0"
      },
      {
        "id": "sample-user-2-item-10",
        "type": "car",
        "x": 25.5,
        "y": 11.5,
        "w": 4.38,
        "h": 1.83,
        "angle": 0,
        "color": "#1565c0"
      },
      {
        "id": "sample-user-2-item-11",
        "type": "car",
        "x": 19.25,
        "y": 11.5,
        "w": 4.38,
        "h": 1.83,
        "angle": 0,
        "color": "#1565c0"
      },
      {
        "id": "sample-user-2-item-12",
        "type": "car",
        "x": 13.75,
        "y": 11.25,
        "w": 4.38,
        "h": 1.83,
        "angle": 0,
        "color": "#1565c0"
      },
      {
        "id": "sample-user-2-item-13",
        "type": "car",
        "x": 20.25,
        "y": 5.25,
        "w": 4.38,
        "h": 1.83,
        "angle": 0,
        "color": "#1565c0"
      }
    ]
  }
];

/** Sample level by id, or null. */
export function getSampleLevel(id) {
  return SAMPLE_LEVELS.find((l) => l.id === id) || null;
}

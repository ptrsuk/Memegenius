import { MemeTemplate } from "./schemas.js";

export const memeTemplates: MemeTemplate[] = [
  {
    id: "distracted-boyfriend",
    label: "Distracted Boyfriend",
    imageUrl: "https://cdn.memegenius.local/templates/distracted-boyfriend.jpg",
    tags: ["classic", "two-panel"],
    captionSlots: [
      { id: "slot-a", x: 0.25, y: 0.3, width: 0.4, rotation: 0, maxChars: 40, align: "left", textColor: "white" },
      { id: "slot-b", x: 0.7, y: 0.35, width: 0.4, rotation: 0, maxChars: 40, align: "left", textColor: "white" },
      { id: "slot-c", x: 0.5, y: 0.75, width: 0.5, rotation: 0, maxChars: 80, align: "center", textColor: "white" },
    ],
    isActive: true,
  },
  {
    id: "two-buttons",
    label: "Two Buttons",
    imageUrl: "https://cdn.memegenius.local/templates/two-buttons.jpg",
    tags: ["choices"],
    captionSlots: [
      { id: "slot-a", x: 0.4, y: 0.28, width: 0.55, rotation: -12, maxChars: 50, align: "center", textColor: "white" },
      { id: "slot-b", x: 0.62, y: 0.49, width: 0.55, rotation: 12, maxChars: 50, align: "center", textColor: "white" },
      { id: "slot-c", x: 0.52, y: 0.8, width: 0.6, rotation: 0, maxChars: 70, align: "center", textColor: "white" },
    ],
    isActive: true,
  },
  {
    id: "drake-hotline",
    label: "Drake Hotline Bling",
    imageUrl: "https://cdn.memegenius.local/templates/drake-hotline.jpg",
    tags: ["two-panel"],
    captionSlots: [
      { id: "slot-a", x: 0.55, y: 0.25, width: 0.6, rotation: 0, maxChars: 50, align: "left", textColor: "white" },
      { id: "slot-b", x: 0.55, y: 0.75, width: 0.6, rotation: 0, maxChars: 50, align: "left", textColor: "white" },
    ],
    isActive: true,
  },
  {
    id: "expanding-brain",
    label: "Expanding Brain",
    imageUrl: "https://cdn.memegenius.local/templates/expanding-brain.jpg",
    tags: ["ranking"],
    captionSlots: [
      { id: "slot-a", x: 0.55, y: 0.17, width: 0.7, rotation: 0, maxChars: 45, align: "left", textColor: "white" },
      { id: "slot-b", x: 0.55, y: 0.35, width: 0.7, rotation: 0, maxChars: 45, align: "left", textColor: "white" },
      { id: "slot-c", x: 0.55, y: 0.57, width: 0.7, rotation: 0, maxChars: 45, align: "left", textColor: "white" },
      { id: "slot-d", x: 0.55, y: 0.8, width: 0.7, rotation: 0, maxChars: 45, align: "left", textColor: "white" },
    ],
    isActive: true,
  },
];


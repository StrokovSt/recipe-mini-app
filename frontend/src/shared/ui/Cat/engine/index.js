// Котик с книжкой: рисованная кукла на WebGL2, без библиотек. Состояние меняет код, переход плавный из любого момента.
// board.js рисует кадр по позе, motion.js превращает ключевые кадры в движение, paper.js считает лист бумаги,
// states.js хранит позы и эмоции, cat.js решает, как перейти из одного состояния в другое, dust.js рассыпает на ветру открытку под котиком
export { createStage } from "./board.js";
export { createCat, createReading } from "./cat.js";
export { createDust } from "./dust.js";

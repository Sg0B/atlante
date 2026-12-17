import raw from "./demo.json";
import { parseDataset } from "./load";
export const demo = parseDataset(raw).records;

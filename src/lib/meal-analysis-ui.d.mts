export const MYDIET_DESIGN_TOKENS: Readonly<{
  color: Readonly<Record<string, string>>;
  spacing: readonly number[];
  radius: Readonly<Record<string, number>>;
  touchTarget: number;
  fontFamily: string;
}>;
export function getFoodAnchor(item: any): {x:number;y:number;side:'left'|'right'} | null;
export function buildFoodAnnotations(items?: any[]): Array<{id:string;name:string;calories:number|null;anchor:{x:number;y:number;side:'left'|'right'}}>;
export function getMacroEnergyDistribution(nutrition: any): {protein:number;carbs:number;fat:number} | null;
export function getModelReportedSignals(item: any): {foodIdentification:number|null;portionEstimate:number|null;disclosure:string};
export function formatApproximateWeight(grams:number): string | null;
export function getAnalysisMotionState(state:'idle'|'analyzing'|'success'|'error'): {visible:boolean;label:string;motion:'none'|'indeterminate-sweep'};

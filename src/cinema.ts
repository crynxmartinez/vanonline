export const presentations = [
  "Cinematic",
  "Standard",
  "Quick",
  "Reduced Motion",
  "Learning",
] as const;
export type Presentation = (typeof presentations)[number];
export const chooseMode = (
  p: { presentation?: string; reduced: boolean },
  system = false,
): Presentation =>
  system || p.reduced
    ? "Reduced Motion"
    : (presentations.find((x) => x === p.presentation) ?? "Cinematic");
export const expanded = (m: Presentation) =>
  m === "Cinematic" || m === "Learning";
export const travelRate = (m: Presentation, rate: number) =>
  m === "Quick" ? rate * 1.7 : rate;
export function checkTiming(mode: Presentation, sixth: boolean, speed: number) {
  const normal = expanded(mode) ? 850 : mode === "Quick" ? 330 : mode === "Reduced Motion" ? 0 : 540;
  return {
    delay: sixth && expanded(mode) ? 1000 / speed : 0,
    duration: normal / speed,
  };
}
export const rideTime = (grade: number, kind: string) =>
  kind === "stride"
    ? 2800
    : kind === "persona"
      ? 2700
      : ([400, 680, 990][grade] ?? 2650);
export const accent: Record<string, string> = {
  "Keter Sanctuary": "radiance",
  "Dragon Empire": "ember",
  "Dark States": "shadow",
  "Brandt Gate": "grid",
  Stoicheia: "tide",
  "Lyrical Monasterio": "stage",
};
export function signature(
  key: number | null,
  retired: boolean,
  stood: boolean,
) {
  switch (key) {
    case 4:
      return "flame";
    case 2004:
      return "sun";
    case 4001:
      return retired ? "vortex" : "";
    case 8:
      return stood ? "surge" : "";
    default:
      return "";
  }
}

export let language = ["en", "zh"];
export let removeDefaultStopWordFilter = false;

export function setLanguage(value: string[]): void {
  language = value;
}

export function setRemoveDefaultStopWordFilter(value: boolean): void {
  removeDefaultStopWordFilter = value;
}

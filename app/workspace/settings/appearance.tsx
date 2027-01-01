"use client";
import { useEffect, useState } from "react";

const key = "yokubo-appearance";
type Appearance = "light" | "dark" | "system";
function applyTheme(value: Appearance) {
  const light = value === "light" || (value === "system" && window.matchMedia("(prefers-color-scheme: light)").matches);
  document.documentElement.dataset.appearance = light ? "light" : "dark";
}
function savedAppearance(): Appearance {
  try { const value = localStorage.getItem(key); return value === "light" || value === "dark" || value === "system" ? value : "light"; } catch { return "light"; }
}
export function AppearanceProvider() {
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const refresh = () => applyTheme(savedAppearance());
    refresh(); media.addEventListener("change", refresh); window.addEventListener("storage", refresh);
    return () => { media.removeEventListener("change", refresh); window.removeEventListener("storage", refresh); };
  }, []);
  return null;
}
export function AppearanceSettings() {
  const [value, setValue] = useState<Appearance>("light");
  const [saved, setSaved] = useState(true);
  useEffect(() => { setValue(savedAppearance()); }, []);
  function change(next: Appearance) { setValue(next); applyTheme(next); try { localStorage.setItem(key, next); setSaved(true); } catch { setSaved(false); } }
  return <div><div className="appearance-options" role="group" aria-label="Appearance">{(["light", "dark", "system"] as const).map(option => <button key={option} type="button" className={`appearance-choice${value === option ? " selected" : ""}`} aria-pressed={value === option} onClick={() => change(option)}>{option === "light" ? "☀ Light" : option === "dark" ? "☾ Dark" : "◐ Match device"}</button>)}</div><p>{saved ? "Saved on this browser and device." : "This browser couldn’t save your preference."}</p></div>;
}

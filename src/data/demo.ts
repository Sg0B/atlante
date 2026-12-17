import type { Beer } from "../engine";
// Tutte le birre e i birrifici sono inventati.
function series(
  family: string,
  style: string,
  substyle: string,
  names: string,
  brewery = "Officina delle Felci",
): Beer[] {
  return names.split("|").map((name) => ({
    id: "demo-" + name.toLowerCase().replaceAll(" ", "-"),
    name,
    breweries: name === "Bosco Alto" ? [brewery, "Orto di Carta"] : [brewery],
    tags: name === "Bosco Alto" ? ["DDH", "collaborazione"] : [],
    declaredStyle: substyle || style || null,
    family,
    style,
    substyle,
    source: "Fixture sintetica v1",
    status: family ? "identificata" : "da identificare",
    availability: null,
  }));
}
export const demo = [
  ...series("Ale", "IPA", "American IPA", "Bosco Alto|Selce|Lince|Brezza"),
  ...series("Ale", "IPA", "Hazy IPA", "Nuvola|Bruma|Nebbia"),
  ...series("Ale", "IPA", "Double IPA", "Doppia Luna|Meriggio"),
  ...series("Ale", "Pale Ale", "", "Ginestra|Costa|Alba|Iride"),
  ...series("Ale", "Stout", "", "Eclisse|Ombra|Basalto"),
  ...series("Ale", "Saison", "", "Germoglio|Salice"),
  ...series(
    "Lager",
    "Pils",
    "",
    "Radura|Prato|Vento|Luce|Campo",
    "Orto di Carta",
  ),
  ...series("Lager", "Helles", "", "Rugiada|Sole|Miele|Aura", "Orto di Carta"),
  ...series("Lager", "Bock", "", "Cervo|Daino|Faggio"),
  ...series("Acide e miste", "Gose", "", "Selvaggia|Salina|Marea|Onda"),
  ...series("Acide e miste", "Gueuze", "", "Mora|Rovo|Riccio"),
  ...series("Speciali", "Alle castagne", "", "Ricamo|Autunno|Corteccia"),
  ...series("Speciali", "Al miele", "", "Polline|Favo"),
  ...series("", "", "", "Erbario|Petalo|Quercia|Pietra"),
];

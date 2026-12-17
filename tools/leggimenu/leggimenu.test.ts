import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { disallowed } from "./cli";
import {
  anomalyOf,
  categoryScope,
  findStyle,
  producerKey,
  splitName,
} from "./normalize";
import { isBlockPage, parseCategoryPage, parseHome, sanitizeDetails } from "./parse";
import { buildExtraction, SOURCE_URL } from "./pipeline";
import { proposedTaxonomy as taxonomy } from "./taxonomy";

const fixture = (f: string) =>
  readFileSync(join(import.meta.dirname, "fixtures", f), "utf8");

describe("pagine", () => {
  test("categorie dalla pagina iniziale, con il nome più completo", () => {
    const cats = parseHome(fixture("home.html"), SOURCE_URL);
    expect(cats.map((c) => c.id)).toEqual([
      "900001",
      "900002",
      "900003",
      "900004",
      "900005",
      "900006",
    ]);
    expect(cats[0].name).toBe("IPA alta fermentazione");
  });

  test("voci di una categoria, senza prezzi né prosa integrale", () => {
    const page = parseCategoryPage(fixture("900001.html"));
    expect(page.categoryId).toBe("900001");
    expect(page.strategy).toBe("pulsante-ordine");
    expect(page.items).toHaveLength(8);
    const first = page.items[0];
    expect(first.originalName).toMatch(/^Nebbia Alta 44 Cl\./);
    const all = JSON.stringify(page.items);
    expect(all).not.toMatch(/€|9,50|7,00/);
    expect(all).not.toMatch(/frutta tropicale/);
    expect(all).not.toMatch(/Aggiungi/);
    expect(page.items[1].details).toEqual(["DDH IPA"]);
  });

  test("ID dal nome del file quando la pagina salvata non riporta l'URL", () => {
    const page = parseCategoryPage(
      fixture("900006.html"),
      `${SOURCE_URL}/900006`,
    );
    expect(page.categoryId).toBe("900006");
    expect(page.items).toHaveLength(2);
  });

  test("markup a card: un ID per voce, descrizioni con <br> mai conservate", () => {
    const page = parseCategoryPage(fixture("900007.html"));
    expect(page.strategy).toBe("card-voce");
    expect(page.items.map((i) => i.itemId)).toEqual(["111", "112"]);
    expect(page.items[0].originalName).toBe(
      "PRATO 900 CASTAGNA LAGER | 6% | 20 IBU Monte Chiaro",
    );
    const all = JSON.stringify(page.items);
    expect(all).not.toMatch(/bicchiere|castagne|5\.50|€/);
  });

  test("pagine di blocco riconosciute", () => {
    expect(isBlockPage(fixture("blocked.html"))).toBe(true);
    expect(isBlockPage(fixture("900001.html"))).toBe(false);
  });

  test("dettagli lunghi ridotti ai soli segmenti etichettati", () => {
    const { details, omitted } = sanitizeDetails([
      "€ 7,00",
      "Una birra di grande carattere nata dalla collaborazione tra amici, Stile: Hazy IPA, con luppoli neozelandesi e un finale lungo",
    ]);
    expect(details).toEqual(["Stile: Hazy IPA"]);
    expect(omitted).toBe(2);
  });
});

describe("scomposizione", () => {
  test("etichette esplicite", () => {
    const s = splitName(
      "Nebbia Alta 44 Cl. (lattina) Birrificio: Luppolo Errante Paese: Italia Stile: Imperial-Double IPA Gusto: Amaro",
      [],
    );
    expect(s).toMatchObject({
      name: "Nebbia Alta",
      producers: ["Luppolo Errante"],
      producerSource: "etichetta",
      style: "Imperial-Double IPA",
      styleSource: "etichetta",
    });
  });

  test("separatori e stile nei dettagli", () => {
    const s = splitName("Vento Storto | Luppolo Errante | 6,2%", ["DDH IPA"]);
    expect(s).toMatchObject({
      name: "Vento Storto",
      producers: ["Luppolo Errante"],
      producerSource: "separatore",
      style: "DDH IPA",
      styleSource: "dettagli",
    });
  });

  test("stile nel nome, produttore assente: null, non inventato", () => {
    const s = splitName("Ombra Lunga 8.2% Black Ipa", []);
    expect(s).toMatchObject({
      name: "Ombra Lunga",
      producers: [],
      style: "Black Ipa",
    });
  });

  test("Prod. senza due punti e produttore riconosciuto dal dizionario", () => {
    expect(
      splitName("Sentiero Latt.33cl. Double Ipa 8%vol. Prod.Collina Verde", []),
    ).toMatchObject({
      name: "Sentiero",
      producers: ["Collina Verde"],
      style: "Double Ipa",
      // "Collina" non è l'abbreviazione coll.
      collaboration: false,
    });
    const known = new Map([[producerKey("Collina Verde"), "Collina Verde"]]);
    expect(
      splitName("Faro Spento Session Ipa 4,2% Collina Verde", [], known),
    ).toMatchObject({
      name: "Faro Spento",
      producers: ["Collina Verde"],
      producerSource: "dizionario",
    });
  });

  test("collaborazioni segnalate", () => {
    const s = splitName(
      "Doppio Gioco 33 Cl. (latt)(coll. Collina Verde) Birr: Luppolo Errante Italia Stile: Imperial-Double IPA Alc: 8,50%",
      [],
    );
    expect(s.name).toBe("Doppio Gioco");
    expect(s.collaboration).toBe(true);
    expect(s.producers[0]).toMatch(/^Luppolo Errante/);
  });

  test("stile libero: la parola birra non fa parte dello stile", () => {
    expect(findStyle("Giant Birra IPA - 7,5%")?.style).toBe("IPA");
  });

  test("produttore ripulito da paese e parentesi, mai un paese da solo", () => {
    expect(
      splitName("Noto 33 Cl. Birr: Puhaste Br. Paese: Estonia Stile: Porter", []).producers,
    ).toEqual(["Puhaste Br"]);
    expect(splitName("Faro Prod.Menaresta Stato Italia Stile Dubbel", []).producers).toEqual([
      "Menaresta",
    ]);
    expect(splitName("Rami Prod: Radiocraft Br. (Castelli Romani)", []).producers).toEqual([
      "Radiocraft Br.",
    ]);
    expect(anomalyOf("StoFavo 33 Cl. Stile: Idromele")).toMatch(/esclusa/);
  });

  test("chiave dei produttori senza forme generiche", () => {
    expect(producerKey("Birrificio War")).toBe(producerKey("Birr. War"));
    expect(producerKey("Puhaste Br.")).toBe(producerKey("Puhaste Brew"));
    expect(producerKey("Mc 77")).toBe(producerKey("MC77"));
  });

  test("righe tecniche e categorie", () => {
    expect(anomalyOf("Lotto: L139H T.M.C.: 24/11/2026")).toMatch(/lotto/);
    expect(anomalyOf("Nebbia Alta")).toBeNull();
    expect(anomalyOf("Ciliegia 25 Cl. Prod: Prova Stile: Lambic-Fruit Colore: Rosso")).toBeNull();
    expect(anomalyOf("Prosecco di prova")).toMatch(/vino/);
    expect(categoryScope("Vino e Bollicine").scope).toBe("excluded");
    expect(categoryScope("Sidro").scope).toBe("cider");
    expect(categoryScope("Birre e Sidri Analcolici e Low Alcol").scope).toBe("mixed");
    expect(categoryScope("Specialità Gastronomiche Fiorentine").scope).toBe("excluded");
    expect(categoryScope("Bevande Analcoliche").scope).toBe("excluded");
    expect(categoryScope("Bock Doppelbock").scope).toBe("beer");
    expect(categoryScope("SEASON Alta Fermantazione").scope).toBe("beer");
    expect(categoryScope("BIRRE DI NATALE").scope).toBe("beer");
  });

  test("robots.txt", () => {
    const robots = "User-agent: *\nDisallow: /wp-admin/\nAllow: /wp-admin/admin-ajax.php";
    expect(disallowed(robots, "/menu/dagiacomocraftbeer")).toBe(false);
    expect(disallowed(robots, "/wp-admin/x")).toBe(true);
    expect(disallowed(robots, "/wp-admin/admin-ajax.php")).toBe(false);
  });
});

describe("estrazione completa", () => {
  const files = ["home.html", "900001.html", "900002.html", "900003.html", "900004.html"];
  const pages = files.map((f) => parseCategoryPage(fixture(f)));
  pages.push(parseCategoryPage(fixture("900006.html"), `${SOURCE_URL}/900006`));
  const result = buildExtraction({
    categories: parseHome(fixture("home.html"), SOURCE_URL),
    pages: pages.filter((p) => p.categoryId),
    taxonomy,
    extractedAt: "2026-12-17T12:00:00.000Z",
  });

  test("birre e sidri contati separatamente, categorie escluse non lette", () => {
    const { report } = result;
    const read = (report.categories as { read: { id: string }[] }).read.map((c) => c.id);
    expect(read).not.toContain("900003");
    expect(read).not.toContain("900005");
    expect(result.candidates.counts).toEqual({ beer: 10, cider: 3 });
    expect(report.candidates).toMatchObject({ beer: 10, cider: 3 });
  });

  test("duplicati tra categorie uniti, omonimi con produttore diverso segnalati", () => {
    const nebbia = result.candidates.candidates.filter((c) => c.name === "Nebbia Alta");
    expect(nebbia).toHaveLength(1);
    expect(nebbia[0].provenance.categories).toEqual([
      "IPA alta fermentazione",
      "Le Birre della Settimana!",
    ]);
    const quarzo = result.candidates.candidates.filter((c) => c.name === "Quarzo");
    expect(quarzo).toHaveLength(2);
    expect(quarzo.every((q) => q.review.reasons.some((r) => r.startsWith("stesso nome")))).toBe(true);
    expect(result.report.records).toMatchObject({ exactDuplicatesMerged: 1 });
  });

  test("voci ambigue in revisione, scartate con motivo, disponibilità mai assegnata", () => {
    const scartate = result.review.records.filter((r) => r.kind === "scartata");
    expect(scartate.map((r) => r.originalName)).toEqual([
      "Lotto: L139H T.M.C.: 24/11/2026",
    ]);
    // Nella categoria mista, senza indizi, la voce è una birra presunta e va in revisione.
    const bollicina = result.candidates.candidates.find((c) => c.name === "Bollicina misteriosa")!;
    expect(bollicina.beverageType).toBe("beer");
    expect(bollicina.review.reasons).toContain(
      "categoria mista: birra presunta, nessun indizio nel testo",
    );
    expect(result.candidates.candidates.every((c) => c.availability === null)).toBe(true);
    const quarzo = result.candidates.candidates.find(
      (c) => c.name === "Quarzo" && !c.producerIds.length,
    )!;
    expect(quarzo.status).toBe("da identificare");
    expect(quarzo.review.reasons).toContain("produttore non indicato");
  });

  test("sidri con tassonomia propria e produttori cidery", () => {
    const sidri = result.candidates.candidates.filter((c) => c.beverageType === "cider");
    expect(sidri.map((s) => s.name).sort()).toEqual(["Mela Leggera", "Mela Rossa", "Pomona"]);
    // "Brut" è un grado di dolcezza del sidro: finisce nello stile, e la voce va in revisione.
    expect(sidri.find((s) => s.name === "Pomona")!.declaredStyle).toBe("Brut Sidro");
    const ids = new Set(sidri.flatMap((s) => s.producerIds));
    const prods = result.producers.producers.filter((p) => ids.has(p.id));
    expect(prods.every((p) => p.type === "cidery")).toBe(true);
    for (const s of sidri)
      for (const c of s.classification.candidates) expect(c.path.startsWith("Sidri")).toBe(true);
  });

  test("classificazione: certa solo da stile esatto, le altre nell'elenco incerte", () => {
    const nebbia = result.candidates.candidates.find((c) => c.name === "Nebbia Alta")!;
    expect(nebbia.classification.confidence).toBe("certa");
    expect(nebbia.taxonomyId).toBe("double-ipa");
    const ids = result.uncertain.records.map((r) => r.id);
    expect(ids).not.toContain(nebbia.id);
    for (const c of result.candidates.candidates)
      if (c.classification.confidence !== "certa") {
        expect(c.taxonomyId).toBeNull();
        expect(ids).toContain(c.id);
      }
  });

  test("proposta di archivio valida per il contratto v2, kind catalog", () => {
    expect(result.report.archiveValidation).toMatchObject({ valid: true });
    expect(result.archive.kind).toBe("catalog");
    expect(result.report.imported).toBe(false);
  });

  test("nessun prezzo nei file", () => {
    const all = JSON.stringify(result);
    expect(all).not.toMatch(/€|\b9,50\b|\b18,00\b/);
  });
});

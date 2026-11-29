"""Browser tests for Gen Assist (headless Chromium via Playwright).

The browser's private file system (OPFS) stands in for the vault folder, so the real reading and
writing code runs unchanged.

Run:  python3 build.py && python3 tests/test_app.py [--shots]
"""
import functools, http.server, os, sys, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = os.path.join(ROOT, "tests", "screenshots")
GED = os.path.join(ROOT, "tests", "sample.ged")
failures = []


def check(cond, msg):
    print(("ok   " if cond else "FAIL ") + msg)
    if not cond:
        failures.append(msg)


def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


PICKER = """window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle(window.__vaultName || 'vault', { create: true });"""
DIRS = """async (name) => { const v = await (await navigator.storage.getDirectory()).getDirectoryHandle(name); const out = [];
  for await (const [n, h] of v.entries()) if (h.kind === 'directory') out.push(n); return out.sort(); }"""
READ = """async (path) => { let d = await (await navigator.storage.getDirectory()).getDirectoryHandle('vault'); const parts = path.split('/');
  for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p); return await (await (await d.getFileHandle(parts.at(-1))).getFile()).text(); }"""
LIST = """async (folder) => { let d = await (await navigator.storage.getDirectory()).getDirectoryHandle('vault');
  for (const p of folder.split('/').filter(Boolean)) d = await d.getDirectoryHandle(p);
  const out = []; for await (const [n, h] of d.entries()) if (h.kind === 'file') out.push(n); return out.sort(); }"""
WRITE = """async ([path, text]) => { let d = await (await navigator.storage.getDirectory()).getDirectoryHandle('vault'); const parts = path.split('/');
  for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p); const h = await d.getFileHandle(parts.at(-1), { create: true });
  const w = await h.createWritable(); await w.write(text); await w.close(); }"""
CLEAR = """async () => { const r = await navigator.storage.getDirectory(); for (const n of ['vault', 'empty2', 'other']) try { await r.removeEntry(n, { recursive: true }); } catch {} indexedDB.deleteDatabase('gen-assist'); }"""


def card(pg, name):
    return pg.locator(f"#stage .card[data-path='Persons/{name}.md']")


def shot(pg, name):
    if "--shots" in sys.argv:
        os.makedirs(SHOTS, exist_ok=True)
        pg.screenshot(path=os.path.join(SHOTS, name + ".png"))


def main():
    srv = serve()
    url = f"http://127.0.0.1:{srv.server_address[1]}/GenAssist.html"
    with sync_playwright() as p:
        br = p.chromium.launch()
        ctx = br.new_context(viewport={"width": 1500, "height": 900}, permissions=["clipboard-read", "clipboard-write"])
        ctx.add_init_script(PICKER)
        pg = ctx.new_page()
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(url); pg.evaluate(CLEAR); pg.reload()

        # --- a new vault
        pg.click("#openBtn2")
        pg.wait_for_selector("#setupDlg[open]")
        pg.fill("#sTitle", "Marie's unknown father")
        pg.fill("#sQuestion", "Who is the father of Marie Hokstad, born 1928 in Melhus?")
        pg.click("#setupForm button[value=ok]")
        pg.wait_for_function("() => document.getElementById('status').textContent.includes('set up')")
        files = pg.evaluate(LIST, "")
        check("Marie's unknown father.md" in files, "the case note is created at the top of the vault")
        case = pg.evaluate(READ, "Marie's unknown father.md")
        check("type: case" in case and "## Next steps" in case, "the case note has its type and sections")
        check(pg.locator("#impHere").count() == 1, "an empty vault offers the GEDCOM import")

        # --- import
        pg.set_input_files("#gedFile", GED)
        pg.wait_for_selector("#importDlg[open]")
        body = pg.inner_text("#importBody")
        check("19" in body and "MYHERITAGE" in body.upper(), "the preview shows 19 people and where the file came from")
        check("Per Olav Lien 1952" in body, "the preview shows the note names")
        pg.click("#impGo")
        pg.wait_for_selector("#pickDlg[open]")
        persons = pg.evaluate(LIST, "Persons")
        check(len(persons) == 19, f"19 person notes are written (got {len(persons)})")
        logs = pg.evaluate(LIST, "Log")
        check(any("GEDCOM import" in n for n in logs), "the import is logged")
        per = pg.evaluate(READ, "Persons/Per Olav Lien 1952.md")
        check("father: \"[[Johan Olsen Lien 1925]]\"" in per and "mother: \"[[Marie Hokstad 1928]]\"" in per, "father and mother are links to their notes")
        check("born: 1952-03-14" in per and "birthParish: Melhus" in per and "birthCounty: Sør-Trøndelag" in per, "dates become ISO and places get parish and county")
        check("the farm Hokstad. The family story" in per, "a note split over CONC lines is joined")
        ing = pg.evaluate(READ, "Persons/Ingeborg Pedersdatter Rønning 1895.md")
        check("patronymic: Pedersdatter" in ing and "farmName: Rønning" in ing and "born: 1895-05-17" in ing, "patronymic and farm name are split; a baptism stands in for a missing birth")
        check("birthFarm: \"\"" not in ing, "empty properties are written as empty")
        ole = pg.evaluate(READ, "Persons/Ole Ellingsen Lien 1858.md")
        check("born: \"1858–1861\"" in ole, "a date range is kept readable")
        ivar = pg.evaluate(READ, "Persons/Ivar Olsen Lien 1928.md")
        check("emigrated: 1950 USA" in ivar, "the emigration is recorded")
        kari = pg.evaluate(READ, "Persons/Kari Olsdatter 1866.md")
        check("patronymic: Olsdatter" in kari and "farmName:\n" in kari, "a surname that is a patronymic goes to patronymic")
        ola = pg.evaluate(READ, "Persons/Ola Olsen Lien 1890.md")
        check("born: abt. 1890" in ola, "an approximate date is kept as abt.")
        johan = pg.evaluate(READ, "Persons/Johan Olsen Lien 1925.md")
        check("[[Marie Hokstad 1928]]" in johan, "partners are linked")

        # --- the main person
        pg.fill("#pickQ", "per olav")
        pg.click("#pickList button[data-pick]")
        pg.wait_for_selector("#stage .card")
        case = pg.evaluate(READ, "Marie's unknown father.md")
        check("mainPerson: \"[[Per Olav Lien 1952]]\"" in case, "the main person is saved in the case note")
        check("gaId:" in per, "every imported person gets a Gen Assist id")
        check(len(pg.evaluate(LIST, ".genassist")) == 1, "the import saves a snapshot for the Not yet on Ancestry list")
        check(pg.locator("#tabs [data-tab=case] .pill").count() == 0, "right after the import nothing is waiting for Ancestry")

        # --- the ancestors view
        check(card(pg, "Per Olav Lien 1952").count() == 1 and "is-main" in card(pg, "Per Olav Lien 1952").get_attribute("class"), "the main person is drawn and marked")
        check("paternal" in card(pg, "Johan Olsen Lien 1925").get_attribute("class"), "the father is on the paternal side")
        check("maternal" in card(pg, "Marie Hokstad 1928").get_attribute("class"), "the mother is on the maternal side")
        ivar_cards = card(pg, "Ivar Pedersen Gravråk 1830")
        check(ivar_cards.count() == 2, f"pedigree collapse: Ivar Pedersen Gravråk is drawn twice (got {ivar_cards.count()})")
        check("×2" in ivar_cards.first.inner_text(), "and marked as the same person")
        check(pg.locator("#stage .card.empty[data-add=father][data-child='Persons/Marie Hokstad 1928.md']").count() == 1, "Marie's unknown father is an empty slot to fill")
        n_cards = pg.locator("#stage .card[data-path]").count()
        check(n_cards == 16, f"16 ancestor cards in 5 generations (got {n_cards})")
        shot(pg, "1-ancestors")

        # --- generations and folding
        pg.select_option("#gens", "3")
        check(card(pg, "Ivar Pedersen Gravråk 1830").count() == 0, "3 generations hide the great-great-grandparents")
        pg.select_option("#gens", "5")
        pg.click("#stage .card[data-path='Persons/Ola Olsen Lien 1890.md'] .fold")
        check(card(pg, "Ole Ellingsen Lien 1858").count() == 0, "folding Ola hides his ancestors")
        pg.click("#stage .card[data-path='Persons/Ola Olsen Lien 1890.md'] .fold")
        check(card(pg, "Ole Ellingsen Lien 1858").count() == 1, "and unfolding shows them again")

        # --- zoom
        before = pg.inner_text("#zoomPct"); pg.click("#zoomIn")
        check(pg.inner_text("#zoomPct") != before, "zoom in changes the scale")

        # --- the family view
        pg.click("#modeSeg button[data-mode=family]")
        check(card(pg, "Linda Lien 1980").count() == 1 and card(pg, "Anne Lien 1955").count() == 1, "the family view shows cousins' lines and siblings")
        check(card(pg, "Mary Johnson 1930").count() == 1, "partners are drawn next to each other")
        top = pg.eval_on_selector("#topSel", "s => s.selectedOptions[0].textContent")
        check("Ola Olsen Lien" in top, f"the family view starts from the paternal grandparents (got {top})")
        shot(pg, "2-family")

        # --- edit: a DNA match
        card(pg, "Linda Lien 1980").click()
        pg.wait_for_selector("#panel:not([hidden]) #pForm")
        pg.fill("#p_cM", "410"); pg.fill("#p_estRelationship", "1C1R")
        pg.click("#pSave")
        pg.wait_for_function("() => document.getElementById('status').textContent.includes('Saved')")
        check("410 cM" in card(pg, "Linda Lien 1980").inner_text(), "the DNA match shows shared cM on the card")
        check("Connector" in card(pg, "Robert Lien 1955").inner_text(), "people between the main person and the match are marked as connectors")
        check("✈ 1950 USA" in card(pg, "Ivar Olsen Lien 1928").inner_text(), "the emigrant has a marker")
        shot(pg, "3-panel")

        # --- rename follows the birth year, links follow the rename
        pg.click("#modeSeg button[data-mode=pedigree]")
        card(pg, "Johan Olsen Lien 1925").click()
        pg.wait_for_selector("#p_born")
        pg.fill("#p_born", "1924-02-02"); pg.click("#pSave")
        pg.wait_for_function("() => document.getElementById('status').textContent.includes('renamed')")
        persons = pg.evaluate(LIST, "Persons")
        check("Johan Olsen Lien 1924.md" in persons and "Johan Olsen Lien 1925.md" not in persons, "changing the birth year renames the note")
        per = pg.evaluate(READ, "Persons/Per Olav Lien 1952.md")
        check("[[Johan Olsen Lien 1924]]" in per, "links to the renamed note follow")
        johan = pg.evaluate(READ, "Persons/Johan Olsen Lien 1924.md")
        check("Johan Olsen Lien 1925" in johan.split("aliases:")[1], "the old name is kept as an alias")
        check(card(pg, "Johan Olsen Lien 1924").count() == 1, "the tree still draws him")

        # --- add a missing parent (with the duplicate check)
        pg.click("#stage .card.empty[data-add=father][data-child='Persons/Marie Hokstad 1928.md']")
        pg.wait_for_selector("#pickDlg[open]")
        pg.fill("#nGiven", "Ola")
        check(pg.locator("#pickList button[data-pick]").count() >= 1, "typing a name shows who is already in the vault")
        pg.fill("#nGiven", "Unknown"); pg.fill("#nFarm", "Farmhand"); pg.fill("#nBorn", "1900")
        pg.click("#nCreate")
        pg.wait_for_function("() => document.getElementById('status').textContent.includes('added as father')")
        marie = pg.evaluate(READ, "Persons/Marie Hokstad 1928.md")
        check("father: \"[[Unknown Farmhand 1900]]\"" in marie, "the new father is linked")
        check(card(pg, "Unknown Farmhand 1900").count() == 1, "and drawn in the tree")

        # --- a change made elsewhere is not overwritten
        card(pg, "Anne Hokstad 1906").click()
        pg.wait_for_selector("#p_hunch")
        text = pg.evaluate(READ, "Persons/Anne Hokstad 1906.md")
        pg.evaluate(WRITE, ["Persons/Anne Hokstad 1906.md", text.replace("hunch:", "hunch: changed in Obsidian")])
        pg.fill("#p_hunch", "mine"); pg.click("#pSave")
        pg.wait_for_function("() => document.getElementById('status').textContent.includes('changed somewhere else')")
        check("changed in Obsidian" in pg.evaluate(READ, "Persons/Anne Hokstad 1906.md"), "a conflicting save is refused and the other change kept")

        # --- encodings
        r = pg.evaluate("""() => { const t = '0 HEAD\\n1 CHAR ANSI\\n0 @I1@ INDI\\n1 NAME Peder /Rønning/\\n0 TRLR\\n';
          const b = new Uint8Array([...t].map(c => c === 'ø' ? 0xF8 : c.charCodeAt(0)));
          const d = decodeGedcom(b.buffer); return parseGedcom(d.text).persons.get('@I1@').farm; }""")
        check(r == "Rønning", f"an ANSI (Windows-1252) file keeps æøå (got {r})")

        # --- the People list and the Case page
        pg.click("#tabs button[data-tab=people]")
        check(pg.locator("#peopleBody tr.clk").count() == 20, "the People list shows everyone")
        pg.click("#tabs button[data-tab=case]")
        check("GEDCOM import" in pg.inner_text("#caseBody"), "the Case page shows the log")

        # --- Not yet on Ancestry (0.3)
        anc = pg.inner_text("#ancBox")
        check("Unknown Farmhand" in anc and "New in Gen Assist" in anc, "a person added in Gen Assist is listed as new")
        check("Born: 1925-02-02 → 1924-02-02" in anc, "a changed birth date is listed with old and new value")
        check("Father: none → Unknown Farmhand (1900–)" in anc, "a new father link on an imported person is listed")
        check("Linda" not in anc and "Anne Hokstad" not in anc, "DNA data and research notes are not listed")
        check(pg.inner_text("#tabs [data-tab=case] .pill") == "3", "the Case tab shows how many are waiting")
        shot(pg, "5-not-on-ancestry")
        pg.click("#ancBox [data-anc='Persons/Johan Olsen Lien 1924.md']")
        pg.wait_for_function("() => document.getElementById('status').textContent.includes('added to Ancestry')")
        check("Johan" not in pg.inner_text("#ancBox"), "ticking Added to Ancestry takes the person off the list")
        check(pg.inner_text("#tabs [data-tab=case] .pill") == "2", "and the count follows")

        # --- reopening: the vault is remembered
        pg.reload()
        pg.wait_for_selector("#stage .card", timeout=10000)
        check(card(pg, "Per Olav Lien 1952").count() == 1, "after a reload the last vault opens again")
        k = int(pg.inner_text("#zoomPct").rstrip("%"))
        check(k >= 40, f"and the tree is fitted to the screen, not tiny (got {k}%)")

        # --- Start AI session (0.2)
        pg.click("#aiBtn")
        pg.wait_for_selector("#pickDlg[open] #aiText")
        prompt = pg.input_value("#aiText")
        check("Svar alltid på norsk" in prompt and "gen-assist-update" in prompt, "the start prompt holds the standing instructions and the update-file format")
        check("Who is the father of Marie Hokstad" in prompt and "Hovedperson:** Per Olav Lien" in prompt, "and the current case: research question and main person")
        check("## Next steps" in prompt, "and the case note's where-we-left-off and next steps")
        check(pg.evaluate("navigator.clipboard.readText()") == prompt, "the prompt is copied to the clipboard")
        check("copied" in pg.inner_text("#pickBody"), "the dialog says it was copied")
        shot(pg, "4-ai-session")
        pg.click("#aiClose")

        # --- the vault check (0.2): a missing folder is put back
        pg.evaluate("async () => (await (await navigator.storage.getDirectory()).getDirectoryHandle('vault')).removeEntry('Sources', { recursive: true })")
        pg.reload()
        pg.wait_for_selector("#stage .card", timeout=10000)
        check("Sources" in pg.evaluate(DIRS, "vault"), "a case vault missing a folder gets it back on opening")
        check("put back" in pg.inner_text("#status"), "and says so")
        n_persons = len(pg.evaluate(LIST, "Persons"))
        check(n_persons == 20, "nothing else in the vault changes")
        pg.click("#tabs button[data-tab=case]")
        check("Johan" not in pg.inner_text("#ancBox") and "Unknown Farmhand" in pg.inner_text("#ancBox"), "the list is the same after reopening the vault")
        pg.click("#tabs button[data-tab=tree]")

        # --- an empty folder gets the standard folders, even if the case setup is skipped
        pg.evaluate("window.__vaultName = 'empty2'")
        pg.click("#openBtn")
        pg.wait_for_selector("#setupDlg[open]")
        pg.click("#setupForm button[value=cancel]")
        check(pg.evaluate(DIRS, "empty2") == ["Log", "Persons", "Sources"], "an empty folder gets Persons, Sources and Log straight away")

        # --- a folder with other things in it and no case note is left alone
        pg.evaluate("""async () => { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('other', { create: true });
          const h = await d.getFileHandle('holiday.txt', { create: true }); const w = await h.createWritable(); await w.write('x'); await w.close(); }""")
        pg.evaluate("window.__vaultName = 'other'")
        pg.click("#openBtn")
        pg.wait_for_selector("#setupDlg[open]")
        pg.click("#setupForm button[value=cancel]")
        check(pg.evaluate(DIRS, "other") == [], "a folder that isn't a vault gets no folders")

        check(not errors, "no script errors" + (f": {errors}" if errors else ""))
        br.close()
    srv.shutdown()
    print("ALL PASSED" if not failures else f"{len(failures)} FAILED")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()

// #/about: how DumpSpot works, in one page. Keepers report, the map makes it public,
// and every report is one tree to plant.
import { $, fmtN } from "../lib/util.js";
import { S } from "../core/state.js";
import { stamp } from "../ui/brand.js";
import { ICONS } from "../ui/icons.js";
import { registerView } from "../ui/shell.js";

export function initAbout() {
  registerView("about", {
    enter() {
      const n = S.all.length, keepers = S.people.size;
      $("#v-about").innerHTML = `
      <article class="page about">
        <header class="page-head">
          <p class="kicker">How DumpSpot works</p>
          <h1 class="page-h">Report trash. <em>Get a tree planted.</em></h1>
          <p class="lede">See trash on your street? Take a photo and drop a pin. It shows up on a public map, and every report adds a tree to plant.</p>
        </header>

        <ol class="chapters">
          <li class="chapter">
            <span class="chapter-n">01</span>
            <div><h2>You report</h2>
            <p>A photo, a pin and a username. No account, no email. You get points, levels and badges.</p></div>
          </li>
          <li class="chapter">
            <span class="chapter-n">02</span>
            <div><h2>It goes on the map</h2>
            <p>See where trash piles up, what kind it is, and which spots keep coming back.</p></div>
          </li>
          <li class="chapter">
            <span class="chapter-n">03</span>
            <div><h2>A tree gets planted</h2>
            <p>1 report = 1 tree. Trees go wherever there's space, not always where you reported. Planting starts soon.</p></div>
          </li>
        </ol>

        <section class="roles">
          <div class="role"><span class="label">Keepers</span><b class="t-figure">${fmtN(keepers)}</b><p class="t-small">People who report.</p><a class="link-btn" href="#/ranks">How points work</a></div>
          <div class="role"><span class="label">Reports</span><b class="t-figure">${fmtN(n)}</b><p class="t-small">Each with a photo, a pin and a time.</p><a class="link-btn" href="#/reports">See all reports</a></div>
          <div class="role"><span class="label">Trees to plant</span><b class="t-figure leaf">${fmtN(n)}</b><p class="t-small">One for every report. Planting starts soon.</p><a class="link-btn" href="#/garden">Visit the garden</a></div>
        </section>

        <section class="contrib">
          <div>
            <p class="label">Contributions welcome</p>
            <h2 class="t-title">Help build DumpSpot</h2>
            <p>Made by Gauri. It isn't open source, but the code is public and help is welcome: bugs, ideas, fixes, design, more cities.</p>
          </div>
          <div class="contrib-actions">
            <a class="sign" href="https://github.com/gauripod/dumpspot.info/blob/main/CONTRIBUTION.md" target="_blank" rel="noopener">How to contribute</a>
            <a class="plate-btn" href="https://github.com/gauripod/dumpspot.info/issues" target="_blank" rel="noopener">Report a bug</a>
          </div>
        </section>

        <section class="about-end">
          <span class="about-stamp">${stamp({ spin: true })}</span>
          <p class="lede">Seen something?</p>
          <a class="sign sign-report" href="#/report"><svg class="i-plus" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>Report a spot</a>
        </section>
      </article>`;
    },
  });
}

// Markup for the list and for the three things the reading pane can hold: a story, the recap, a message.
// Each function returns an HTML string. Text passes through `escape`, except the fields the build
// already delivers as HTML (lead, sections, takeaway).

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escape = text => String(text).replace(/[&<>"]/g, character => ESCAPES[character]);

const MONTHS = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'];

const CHEVRON = '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';

const BACK_BAR = `
  <header class="bar">
    <a class="back" href="#harta">${CHEVRON}<span>Harta</span></a>
    <a class="bar__link" href="#sublinieri">Sublinieri</a>
  </header>`;

export const isPublished = story => story.status === 'published';
export const storyHref = story => `#poveste-${story.id}`;

/** One line of the list: year, place, title. A story that is not written yet is text, not a link. */
function row(story, { place = story.place, modifier = '' } = {}) {
  const content = `
    <span class="row__year">${story.year}</span>
    <span class="row__text">
      <span class="row__place">${escape(place)}</span>
      <span class="row__title"><span class="mark">${escape(story.title)}</span></span>
    </span>`;
  return isPublished(story)
    ? `<a class="row ${modifier}" href="${storyHref(story)}" data-story="${story.id}">${content}</a>`
    : `<div class="row row--planned ${modifier}" data-story="${story.id}">${content}</div>`;
}

export function listView(stories) {
  if (!stories.length) return '<p class="notice">Nicio poveste încă. Prima se adaugă în <code>content/stories</code>.</p>';
  return stories.map(story => row(story, { place: isPublished(story) ? story.place : `${story.place}, de scris` })).join('');
}

/** @param next the story offered at the end, if there is another one to read */
export function storyView(story, next) {
  const [year, month] = story.verified.split('-').map(Number);
  return `${BACK_BAR}
  <article class="story">
    <header class="story__head">
      <p class="story__kicker">${escape(story.place)}, ${story.year}</p>
      <h1 class="story__title" tabindex="-1">${escape(story.title)}</h1>
      <p class="story__lead">${story.lead}</p>
    </header>
    <figure class="story__figure">
      <div class="locator" aria-hidden="true"></div>
      <figcaption>${escape(story.map.caption)}</figcaption>
    </figure>
    ${story.sections.map(section => `
    <section class="story__section">
      <h2>${escape(section.heading)}</h2>
      ${section.html}
    </section>`).join('')}
    <section class="story__section story__takeaway">
      <h2>De ținut minte</h2>
      <p><span class="mark mark--wide mark--on">${story.takeaway}</span></p>
    </section>
    <footer class="story__foot">
      <p class="story__verified">Verificat în ${MONTHS[month - 1]} ${year}.</p>
      <h2>Surse</h2>
      <ul class="sources">
        ${story.sources.map(source => `<li><a href="${escape(source.url)}" rel="noreferrer">${escape(source.label)}</a></li>`).join('')}
      </ul>
    </footer>
    ${next ? row(next, { place: `Următoarea: ${next.place}`, modifier: 'row--next' }) : ''}
  </article>`;
}

/** The recap: the one sentence of every written story. */
export function notesView(stories) {
  const written = stories.filter(isPublished);
  return `
  <header class="bar">
    <a class="wordmark" href="#harta">încă în vigoare</a>
    <a class="bar__link" href="#harta">Harta</a>
  </header>
  <section class="notes">
    <h1 class="notes__title" tabindex="-1">Sublinieri</h1>
    <p class="notes__sub">${written.length ? 'Câte o frază din fiecare poveste.' : 'Aici se adună câte o frază din fiecare poveste. Încă nu e scrisă niciuna.'}</p>
    <ul class="notes__list">
      ${written.map(story => `
      <li>
        <p class="notes__line"><span class="mark mark--wide mark--on">${story.takeaway}</span></p>
        <a class="notes__from" href="${storyHref(story)}">${escape(story.place)}, ${story.year}</a>
      </li>`).join('')}
    </ul>
  </section>`;
}

/** A short page for an address that leads nowhere, or to a story that is not written yet. */
export function messageView(title, text) {
  return `${BACK_BAR}
  <section class="notes">
    <h1 class="notes__title" tabindex="-1">${escape(title)}</h1>
    <p class="notes__sub">${escape(text)} <a href="#harta">Înapoi la hartă</a></p>
  </section>`;
}

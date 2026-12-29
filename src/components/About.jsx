import SectionIndex from './SectionIndex'
import { useState } from 'react'

const team = [
  {
    name: 'Noah Kreier',
    role: 'Beratung, Marke & Umsetzung',
    initials: 'NK',
    photo: '/noah.jpg',
    focus: 'center',
    text: 'Hört zu, fragt nach und macht aus Ihrem Angebot einen Auftritt, der zu Ihnen passt.',
    expertise: ['Verkauf & Beratung', 'Markenaufbau', 'Webentwicklung', 'Inhalte & Texte'],
  },
  {
    name: 'Leon Helg',
    role: 'Entwicklung & Produkt',
    initials: 'LH',
    photo: '/leon.jpg',
    focus: 'center 30%',
    text: 'Programmiert Ihre Seite von Hand und sorgt dafür, dass sie schnell lädt und auf jedem Gerät sitzt.',
    expertise: ['Webentwicklung', 'Inhalte & Texte', 'Markenaufbau'],
  },
]

function Portrait({ member }) {
  const [failed, setFailed] = useState(false)
  return (
    <div className="about-portrait">
      {failed ? (
        member.initials
      ) : (
        <picture style={{ display: 'contents' }}>
          <source srcSet={member.photo.replace(/\.jpe?g$/i, '.webp')} type="image/webp" />
          <img
            src={member.photo}
            alt={`${member.name}, ${member.role} bei Zurio`}
            width="176"
            height="220"
            loading="lazy"
            decoding="async"
            onError={() => setFailed(true)}
            style={{ objectPosition: member.focus }}
          />
        </picture>
      )}
    </div>
  )
}

export default function About() {
  return (
    <section id="about" className="section" style={{ background: 'var(--color-bg-soft)' }}>
      <div className="container-page">
        <SectionIndex n="03" label="Über uns" />

        <div className="about-intro">
          <h2 className="font-display h-section">Wer Ihre Webseite baut</h2>
          <div>
            <p className="about-story">
              Wir sind Noah und Leon. Angefangen hat alles an der Informatikmittelschule in
              Frauenfeld: Dort hat uns die Faszination für Informatik und Webdesign gepackt, und sie
              hat uns bis heute nicht losgelassen.
            </p>
            <p className="lead">
              Wir freuen uns noch immer über sauberen Code, über Schrift, die genau richtig sitzt, und
              über den Moment, in dem aus einer leeren Seite ein fertiger Auftritt wird. Beide sind wir
              ausgebildete Applikationsentwickler EFZ. Und weil wir zu zweit sind, sprechen Sie vom
              ersten Gespräch bis nach dem Launch immer mit den Leuten, die Ihre Seite auch bauen.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8">
          {team.map((m) => (
            <article key={m.name} className="about-card">
              <Portrait member={m} />
              <div>
                <h3 className="font-display" style={{ fontSize: '1.625rem', lineHeight: 1.2, color: 'var(--color-text)', marginBottom: 4 }}>
                  {m.name}
                </h3>
                <p style={{ fontSize: 15, color: 'var(--color-accent-ink)' }}>{m.role}</p>
                <p style={{ marginTop: 16, color: 'var(--color-text-muted)' }}>{m.text}</p>
                <ul className="flex flex-wrap gap-2" style={{ listStyle: 'none', marginTop: 20 }}>
                  {m.expertise.map((skill) => (
                    <li
                      key={skill}
                      style={{ fontSize: 13, color: 'var(--color-text-muted)', background: 'var(--color-bg-soft)', borderRadius: 'var(--radius-sm)', padding: '5px 12px', whiteSpace: 'nowrap' }}
                    >
                      {skill}
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}

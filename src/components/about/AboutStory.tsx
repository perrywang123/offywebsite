import Image from "next/image";
import { Link } from "@/i18n/navigation";
import type { AboutContent, AboutImage } from "@/lib/content/about-config";
import styles from "./AboutStory.module.css";

type Preview = { src: (url: string) => string; go: (href: string) => void };
type PageProps = { content: AboutContent; preview?: Preview };
function StoryLink({
  href,
  preview,
  children,
  className,
}: {
  href: string;
  preview?: Preview;
  children: React.ReactNode;
  className: string;
}) {
  if (preview)
    return (
      <a
        href="#"
        onClick={(e) => {
          e.preventDefault();
          preview.go(href);
        }}
        className={className}
      >
        {children}
      </a>
    );
  if (href.startsWith("https://"))
    return (
      <a href={href} className={className}>
        {children}
      </a>
    );
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}
function Artwork({
  art,
  preview,
  className,
  sizes = "(max-width: 767px) calc(100vw - 40px), 560px",
  priority = false,
}: {
  art: AboutImage;
  preview?: Preview;
  className?: string;
  sizes?: string;
  priority?: boolean;
}) {
  return (
    <Image
      src={preview ? preview.src(art.src) : art.src}
      unoptimized={!!preview}
      width={art.width}
      height={art.height}
      alt={art.alt}
      className={className}
      sizes={sizes}
      priority={priority}
    />
  );
}

export function AboutLanding({ content, preview, storyHref }: PageProps & { storyHref?: string }) {
  const { about: copy, art, show, links } = content;
  return (
    <div className={styles.page} data-about-landing>
      <section className={`container-site ${styles.aboutWrap}`} aria-labelledby="about-title">
        <h1 id="about-title" className={styles.aboutTitle}>
          {copy.title}
        </h1>
        <div className={styles.manifesto}>
          {copy.paragraphs.map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
        </div>
        {show.pair && (
          <div className={styles.aboutPair} id="pair">
            <div className={styles.characterFrame}>
              <Artwork
                art={art["offy-illustration-pair"]}
                preview={preview}
                className={styles.character}
                sizes="(max-width: 767px) 44vw, 500px"
                priority
              />
            </div>
            <Artwork
              art={art["gia-about"]}
              preview={preview}
              className={styles.aboutPortrait}
              sizes="(max-width: 767px) 44vw, 500px"
              priority
            />
          </div>
        )}
        {show.cta && (
          <StoryLink preview={preview} href={storyHref ?? links.target} className={styles.storyCta}>
            {copy.cta}
          </StoryLink>
        )}
      </section>
    </div>
  );
}

function Paragraphs({ items }: { items: readonly string[] }) {
  return (
    <>
      {items.map((paragraph, index) => (
        <p key={index}>{paragraph}</p>
      ))}
    </>
  );
}

export function OffyStory({
  content,
  preview,
  aboutHref = "/about",
}: PageProps & { aboutHref?: string }) {
  const { story: copy, art, show, links } = content;
  const back = (
    <StoryLink href={aboutHref} preview={preview} className={styles.backLink}>
      <span aria-hidden="true">←</span>
      {links.back}
    </StoryLink>
  );
  return (
    <div className={styles.page} data-offy-story>
      <h1 className="sr-only">{copy.title}</h1>
      {show.banner && (
        <Artwork
          art={art["story-banner"]}
          preview={preview}
          className={styles.banner}
          sizes="100vw"
          priority
        />
      )}
      <article className={`container-site ${styles.storyWrap}`}>
        <div className={styles.topReturn}>{back}</div>
        {show.creator && (
          <section className={styles.chapter} aria-labelledby="the-creator">
            <h2 id="the-creator" className={styles.chapterTitle}>
              {copy.creatorTitle}
            </h2>
            <h3 className={styles.creatorLabel}>{copy.creatorLabel}</h3>
            <p className={styles.creatorIntro}>{copy.creatorIntro}</p>
            <div className={styles.creatorGrid}>
              <Artwork
                art={art["gia-story"]}
                preview={preview}
                className={styles.creatorPortrait}
                sizes="(max-width: 899px) 340px, 450px"
              />
              <div className={styles.prose}>
                <Paragraphs items={copy.creatorParagraphs} />
              </div>
            </div>
            {show.quote && (
              <blockquote id="quote" className={`${styles.quote} ${styles.prose}`}>
                <p className={styles.quoteLabel}>{copy.quoteLabel}</p>
                <Paragraphs items={copy.quoteParagraphs} />
              </blockquote>
            )}
          </section>
        )}

        {show.world && (
          <section className={styles.chapter} aria-labelledby="offys-world">
            <h2 id="offys-world" className={styles.chapterTitle}>
              {copy.worldTitle}
            </h2>
            <p className={styles.chapterSubtitle}>{copy.worldSubtitle}</p>
            <Artwork
              art={art["offy-expressions"]}
              preview={preview}
              className={styles.expressions}
              sizes="(max-width: 767px) calc(100vw - 40px), 800px"
            />
            <div className={styles.prose} id="origin">
              <Paragraphs items={copy.originParagraphs} />
              <p id="closing" className={styles.originClosing}>
                {copy.originClosing}
              </p>
              <h3 id="island" className={styles.subheading}>
                {copy.islandTitle}
              </h3>
              <Paragraphs items={copy.islandParagraphs} />
            </div>
            {show.sketches && (
              <div id="sketches" className={styles.sketchGrid}>
                {content.sketches.map((pic, i) => (
                  <figure key={i} data-story-sketch>
                    <Artwork art={pic} preview={preview} />
                  </figure>
                ))}
              </div>
            )}
          </section>
        )}

        {show.reflection && (
          <section className={styles.chapter} aria-labelledby="gias-own-words">
            <h2 id="gias-own-words" className={styles.chapterTitle}>
              {copy.reflectionTitle}
            </h2>
            <p className={styles.reflectionLabel}>{copy.reflectionLabel}</p>
            <div className={styles.prose}>
              {copy.reflections.map((reflection, index) => (
                <section key={index} id={"thought-" + index} className={styles.reflection}>
                  <h3 className={styles.subheading}>{reflection.title}</h3>
                  <Paragraphs items={reflection.paragraphs} />
                </section>
              ))}
            </div>
          </section>
        )}

        {show.collection && (
          <section
            className={`${styles.chapter} ${styles.collection}`}
            aria-labelledby="offy-collection"
          >
            <h2 id="offy-collection" className={styles.collectionHeading}>
              <Artwork art={art["collection-mark"]} preview={preview} />
              <span>{copy.collectionTitle}</span>
            </h2>
            <p className={styles.copyright}>{copy.copyright}</p>
            <p className={styles.rights}>{copy.rights}</p>
            <div id="roster" className={styles.collectionGrid}>
              <Artwork
                art={art["offy-prototype"]}
                preview={preview}
                className={styles.prototype}
                sizes="(max-width: 767px) 240px, 360px"
              />
              <div>
                <ul className={styles.looks} aria-label="Original OFFY character designs">
                  {content.looks.map((look, index) => (
                    <li key={index} data-collection-look>
                      <Artwork
                        art={look}
                        preview={preview}
                        sizes="(max-width: 767px) 30vw, (max-width: 1023px) 20vw, 110px"
                      />
                    </li>
                  ))}
                </ul>
                {show.full && (
                  <a
                    className={styles.artworkLink}
                    href={
                      preview
                        ? preview.src(art["collection-artwork"].src)
                        : art["collection-artwork"].src
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {art["collection-artwork"].alt}
                    <span aria-hidden="true"> ↗</span>
                  </a>
                )}
              </div>
            </div>
          </section>
        )}
        <div className={styles.bottomReturn}>{back}</div>
      </article>
    </div>
  );
}

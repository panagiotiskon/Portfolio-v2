import Arcade from "@/components/arcade/Arcade";
import { Manual } from "@/components/arcade/Manual";
import { SITE, SITE_URL } from "@/lib/site";

const personLd = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: SITE.name,
  url: SITE_URL,
  image: `${SITE_URL}/portrait.png`,
  jobTitle: SITE.jobTitle,
  description: SITE.description,
  alumniOf: { "@type": "CollegeOrUniversity", name: "National and Kapodistrian University of Athens" },
  sameAs: SITE.sameAs,
};

export default function Home() {
  return (
    <>
      <script
        type="application/ld+json"
        // Escape "<" so content can never close the script tag.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(personLd).replace(/</g, "\\u003c") }}
      />
      {/* no script, no game: the manual stands alone */}
      <noscript><style>{".track,.again{display:none}"}</style></noscript>
      <Arcade>
        <Manual />
      </Arcade>
    </>
  );
}

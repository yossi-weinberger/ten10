/**
 * The parts of public/locales/{he,en}/landing.json that the landing JSON-LD needs.
 *
 * The React landing page builds the same JSON-LD graph as the build-time snapshot
 * (landingSnapshot.ts). Importing the full landing.json files into the client would add ~11 KB
 * gzip to the landing chunk; this trimmed copy holds only meta.description and faq.items.
 *
 * scripts/landing-jsonld-data-sync.test.ts fails if this copy drifts from the locale files.
 */
import type { LandingLocale } from "./landingSnapshot";

export const landingJsonLdHe: LandingLocale = {
  "meta": {
    "description": "המערכת המתקדמת לניהול מעשרות. חישובים אוטומטיים, תזכורות חכמות, גרסת ווב ודסקטופ. מאושר הלכתית."
  },
  "faq": {
    "items": [
      {
        "question": "איך הנתונים שלי מוגנים?",
        "answer": "אבטחת המידע היא בעדיפות עליונה. בגרסת המחשב, כל הנתונים נשמרים בקובץ SQLite מקומי על המחשב האישי שלך בלבד, והקובץ לא מועלה לשרת. בגרסת האתר, הנתונים מוצפנים ונשמרים ב-PostgreSQL מאובטח עם Row Level Security (RLS)."
      },
      {
        "question": "האם האפליקציה חינמית?",
        "answer": "כן, האפליקציה חינמית לחלוטין לשימוש אישי. המטרה שלנו היא לזכות את הרבים ולסייע בקיום מצוות מעשר."
      },
      {
        "question": "האם נדרש חיבור לאינטרנט?",
        "answer": "זה תלוי בגרסה שתבחר. בגרסת המחשב (ווינדוס) אפשר לעבוד בלי אינטרנט - כל הנתונים נשמרים על המחשב שלך. החיבור משמש רק לבדיקת עדכונים ולשערי מטבע זר. גרסת האתר דורשת חיבור לאינטרנט כדי לאפשר סנכרון וגישה מכל מקום."
      },
      {
        "question": "האם ניתן לייבא נתונים קיימים?",
        "answer": "כן! אפשר לייבא תנועות ישירות מקובץ CSV או Excel דרך אשף ייבוא מסודר — מעלים, ממפים, סוקרים ומאשרים. בנוסף, ניתן לייצא ולייבא קובץ גיבוי JSON בין גרסת המחשב לגרסת האתר."
      },
      {
        "question": "האם אני יכול להשתמש במערכת גם בנייד?",
        "answer": "כן, גרסת האתר מותאמת לשימוש בטלפונים חכמים. בנוסף, ניתן להתקין אותה כאפליקציית רשת (PWA) ולקבל חוויית שימוש נוחה ומהירה כמו אפליקציה רגילה."
      }
    ]
  }
};

export const landingJsonLdEn: LandingLocale = {
  "meta": {
    "description": "Advanced tithe management system. Automatic calculations, smart reminders, web and desktop versions. Halachically approved."
  },
  "faq": {
    "items": [
      {
        "question": "How is my data protected?",
        "answer": "Data security is our top priority. In the computer version, all data is saved in a local SQLite file on your personal computer only, and the file is not uploaded to a server. In the website version, data is encrypted and saved in secure PostgreSQL with Row Level Security (RLS)."
      },
      {
        "question": "Is the application free?",
        "answer": "Yes, the application is completely free for personal use. Our goal is to help the masses and assist in fulfilling the mitzvah of tithing."
      },
      {
        "question": "Is an internet connection required?",
        "answer": "It depends on the version you choose. In the computer software (Windows) you can work without internet - all data is saved on your computer. The connection is used only to check for updates and for foreign exchange rates. The website version requires internet connection to enable sync and access from anywhere."
      },
      {
        "question": "Can I import existing data?",
        "answer": "Yes! You can import transactions directly from a CSV or Excel file using a guided wizard — upload, map columns, review, and approve. You can also export and import a JSON backup between the desktop and web versions."
      },
      {
        "question": "Can I use the system on mobile too?",
        "answer": "Yes, the website version is adapted for use on smartphones. In addition, it can be installed as a web app (PWA) to provide a convenient and fast user experience like a regular application."
      }
    ]
  }
};

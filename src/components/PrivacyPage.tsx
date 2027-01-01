import SeoHead from "./SeoHead";

const SECTIONS: Array<{ title: string; points: string[] }> = [
    {
        title: "What we keep",
        points: [
            "A random player name, a random player id and the seal you pick. We never ask for your real name, email or phone number.",
            "Your finished games: the cards, the moves, the result and the time. Your stats and game reviews come from these.",
            "Feedback, if you choose to send it after a game.",
        ],
    },
    {
        title: "Who sees it",
        points: [
            "People you play with see your player name, your seal and the cards you play.",
            "Our server and database run on Railway, and the website on Vercel. Like any host, they handle your IP address to deliver the game.",
            "We do not sell your data, show ads or track you across other apps and sites.",
        ],
    },
    {
        title: "On your device",
        points: [
            "Your settings, your player, your unfinished game and your latest offline games are stored on the device. Offline games are sent to our server when you have a connection.",
        ],
    },
    {
        title: "Deleting it",
        points: [
            "Open Settings and choose Delete my data. This removes your player, stats, feedback and games from our server and your device at once.",
            "Games you played with other people stay in their history, without your name.",
            "There are no accounts, so we cannot find your data for you after you lose access to your player.",
        ],
    },
];

const PrivacyPage = () => (
    <section className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <SeoHead
            title="Privacy | big2.app"
            description="What Big Two on big2.app stores about you, who sees it, and how to delete it."
            canonicalPath="/privacy"
        />
        <article className="space-y-6">
            <header className="space-y-2">
                <h1 className="text-3xl font-bold">Privacy</h1>
                <p className="text-muted-foreground">For the big2.app website and the Big Two apps. Updated 1 January 2027.</p>
            </header>
            {SECTIONS.map(({ title, points }) => (
                <section key={title}>
                    <h2 className="text-2xl font-semibold">{title}</h2>
                    <ul className="mt-2 list-disc space-y-1 pl-5">
                        {points.map((point) => (
                            <li key={point}>{point}</li>
                        ))}
                    </ul>
                </section>
            ))}
        </article>
    </section>
);

export default PrivacyPage;

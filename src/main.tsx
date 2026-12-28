import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { SessionProvider } from "./contexts/SessionContext";
import { SettingsProvider } from "./contexts/SettingsContext";
import { validateEnvironment } from "./utils/config";
import "./index.css";

validateEnvironment();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <BrowserRouter>
        <SessionProvider>
            <SettingsProvider>
                <App />
            </SettingsProvider>
        </SessionProvider>
    </BrowserRouter>
);

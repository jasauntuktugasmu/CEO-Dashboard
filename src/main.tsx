const simpan = localStorage.getItem("tema");
document.documentElement.dataset.theme = simpan ?? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
createRoot(document.getElementById("root")!).render(<App />);

// Copia de la función confeti de carrusel-creator-pro (Bienvenida.tsx), con los colores de Salvaje.
// Cada pieza usa la clase .cm-confetti de app/onboarding-app.css.
export function confeti(n = 90) {
  if (typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const colores = ["#80756a", "#b39c7f", "#746f6c", "#ffffff", "#e5ac35"];
  for (let i = 0; i < n; i++) {
    const p = document.createElement("i");
    p.className = "cm-confetti";
    const s = 6 + Math.random() * 6;
    Object.assign(p.style, { left: `${Math.random() * 100}vw`, width: `${s}px`, height: `${s * 0.45}px`, background: colores[i % colores.length], animationDuration: `${2.2 + Math.random() * 1.8}s`, animationDelay: `${Math.random() * 0.4}s` });
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 4800);
  }
}

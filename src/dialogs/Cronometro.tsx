import { useEffect, useState } from 'react';

/** Segundos desde `inicio`: alguns pedidos levam minutos, e sem isso a janela parece travada. */
export function Cronometro({ inicio }: { inicio: number }) {
  const [agora, setAgora] = useState(inicio);
  useEffect(() => {
    const relogio = window.setInterval(() => setAgora(Date.now()), 1000);
    return () => window.clearInterval(relogio);
  }, []);
  const segundos = Math.max(0, Math.floor((agora - inicio) / 1000));
  const minutos = Math.floor(segundos / 60);
  return <>{minutos > 0 ? `${minutos} min ${segundos % 60} s` : `${segundos} s`}</>;
}

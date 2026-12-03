import { useState } from "react";
import { api } from "./api";

/**
 * Botão "Explicar com IA" + resultado. `respostaId` é o item_id da resposta (já respondida).
 * `inicial` é uma explicação já salva no banco (a API não chama a IA de novo).
 */
export default function ExplicacaoIA({ respostaId, inicial = "" }) {
  const [estado, setEstado] = useState(inicial ? "pronto" : "ocioso");
  const [texto, setTexto] = useState(inicial);
  const [aviso, setAviso] = useState("Explicação gerada por IA, que pode errar. Confira em fontes confiáveis.");
  const [erro, setErro] = useState("");

  async function explicar() {
    setEstado("carregando");
    setErro("");
    try {
      const r = await api.explicarIA(respostaId);
      setTexto(r.explicacao);
      setAviso(r.aviso || aviso);
      setEstado("pronto");
    } catch (e) {
      setErro(e.message);
      setEstado("erro");
    }
  }

  return (
    <div>
      {estado !== "pronto" && (
        <button type="button" className="btn sec sm" onClick={explicar} disabled={estado === "carregando"}>
          {estado === "carregando" ? "Consultando a IA…" : "✨ Explicar com IA"}
        </button>
      )}
      <div aria-live="polite">
        {estado === "erro" && (
          <p className="err" role="alert">
            {erro} <button type="button" className="btn ghost sm" onClick={explicar}>Tentar de novo</button>
          </p>
        )}
        {estado === "pronto" && (
          <div className="ia-box">
            <h3>✨ Explicação da IA</h3>
            <p>{texto}</p>
            <p className="aviso">{aviso}</p>
          </div>
        )}
      </div>
    </div>
  );
}

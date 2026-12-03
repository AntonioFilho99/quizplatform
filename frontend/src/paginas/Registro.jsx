import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";

export default function Registro() {
  const { cadastrar, usuario } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [erro, setErro] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const diferentes = confirmacao.length > 0 && confirmacao !== password;
  const camposComErro = Object.keys(erro?.dados && typeof erro.dados === "object" ? erro.dados : {});

  async function enviar(e) {
    e.preventDefault();
    if (password !== confirmacao) return;
    setErro(null);
    setEnviando(true);
    try {
      await cadastrar(username.trim(), password);
      navigate("/", { replace: true });
    } catch (err) {
      setErro(err);
      setEnviando(false);
    }
  }

  if (usuario) return <Navigate to="/" replace />;

  return (
    <div className="card auth">
      <h1>Crie sua conta 🚀</h1>
      <p className="sub">Comece a testar seus conhecimentos e acompanhar sua evolução.</p>
      <form onSubmit={enviar} noValidate>
        {erro && <div className="msg" role="alert"><p>{erro.message}</p></div>}
        <div className="campo">
          <label htmlFor="username">Usuário</label>
          <input id="username" type="text" autoComplete="username" required value={username} onChange={(e) => setUsername(e.target.value)} aria-invalid={camposComErro.includes("username")} />
        </div>
        <div className="campo">
          <label htmlFor="password">Senha</label>
          <input id="password" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={camposComErro.includes("password")} aria-describedby="ajuda-senha" />
          <span id="ajuda-senha" className="ajuda">Mínimo de 8 caracteres, sem ser só números nem uma senha comum.</span>
        </div>
        <div className="campo">
          <label htmlFor="confirmacao">Repita a senha</label>
          <input id="confirmacao" type="password" autoComplete="new-password" required value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} aria-invalid={diferentes} aria-describedby={diferentes ? "erro-confirmacao" : undefined} />
          {diferentes && <span id="erro-confirmacao" className="ajuda err" role="alert">As senhas não conferem.</span>}
        </div>
        <button className="btn block" disabled={enviando || !username || !password || diferentes || !confirmacao}>
          {enviando ? "Criando conta…" : "Cadastrar"}
        </button>
      </form>
      <p className="mut" style={{ textAlign: "center", marginTop: "1rem" }}>
        Já tem conta? <Link to="/login">Entrar</Link>
      </p>
    </div>
  );
}

import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";

export default function Login() {
  const { entrar, usuario } = useAuth();
  const navigate = useNavigate();
  const local = useLocation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [erro, setErro] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const destino = local.state?.from?.pathname || "/";

  async function enviar(e) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      await entrar(username.trim(), password);
      navigate(destino, { replace: true });
    } catch (err) {
      setErro(err);
      setEnviando(false);
    }
  }

  if (usuario) return <Navigate to={destino} replace />;

  return (
    <div className="card auth">
      <h1>Bem-vindo de volta 👋</h1>
      <p className="sub">Entre para continuar seus estudos.</p>
      <form onSubmit={enviar} noValidate>
        {erro && <div className="msg" role="alert"><p>{erro.message}</p></div>}
        <div className="campo">
          <label htmlFor="username">Usuário</label>
          <input id="username" type="text" autoComplete="username" required value={username} onChange={(e) => setUsername(e.target.value)} aria-invalid={Boolean(erro)} />
        </div>
        <div className="campo">
          <label htmlFor="password">Senha</label>
          <input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={Boolean(erro)} />
        </div>
        <button className="btn block" disabled={enviando || !username || !password}>
          {enviando ? "Entrando…" : "Entrar"}
        </button>
      </form>
      <p className="mut" style={{ textAlign: "center", marginTop: "1rem" }}>
        Não tem conta? <Link to="/registro">Cadastre-se</Link>
      </p>
    </div>
  );
}

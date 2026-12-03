import { Link, NavLink, Outlet } from "react-router-dom";
import { useAuth } from "./auth";
import { useTema } from "./hooks";

export default function Layout() {
  const { usuario, sair } = useAuth();
  const [tema, alternarTema] = useTema();
  return (
    <>
      <a className="skip-link" href="#conteudo">Pular para o conteúdo</a>
      <header className="nav">
        <nav className="nav-in" aria-label="Principal">
          <Link className="brand" to="/">🧠 QuizTI</Link>
          {usuario ? (
            <>
              <NavLink className="link" to="/" end>Dashboard</NavLink>
              <NavLink className="link" to="/quizzes">Quizzes</NavLink>
              <NavLink className="link" to="/historico">Histórico</NavLink>
              <button type="button" className="btn ghost sm" onClick={sair}>Sair ({usuario.username})</button>
            </>
          ) : (
            <>
              <NavLink className="link" to="/login">Entrar</NavLink>
              <NavLink className="link" to="/registro">Cadastrar</NavLink>
            </>
          )}
          <button type="button" className="icon-btn" onClick={alternarTema} aria-label={tema === "dark" ? "Mudar para o tema claro" : "Mudar para o tema escuro"}>
            🌓
          </button>
        </nav>
      </header>
      <main id="conteudo" className="container" tabIndex={-1}>
        <Outlet />
      </main>
      <footer>QuizTI · estude, erre, aprenda e evolua</footer>
    </>
  );
}

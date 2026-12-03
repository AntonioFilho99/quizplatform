import { Link, Route, Routes } from "react-router-dom";
import { RotaPrivada } from "./auth";
import Layout from "./Layout";
import Categorias from "./paginas/Categorias";
import Dashboard from "./paginas/Dashboard";
import Historico from "./paginas/Historico";
import Login from "./paginas/Login";
import Registro from "./paginas/Registro";
import Resultado from "./paginas/Resultado";
import Rodada from "./paginas/Rodada";

function NaoEncontrada() {
  return (
    <div className="card auth">
      <h1>Página não encontrada</h1>
      <p className="sub">O endereço que você abriu não existe.</p>
      <Link className="btn block" to="/">Ir para o início</Link>
    </div>
  );
}

const privada = (elemento) => <RotaPrivada>{elemento}</RotaPrivada>;

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/login" element={<Login />} />
        <Route path="/registro" element={<Registro />} />
        <Route path="/" element={privada(<Dashboard />)} />
        <Route path="/quizzes" element={privada(<Categorias />)} />
        <Route path="/rodada/:id" element={privada(<Rodada />)} />
        <Route path="/resultado/:id" element={privada(<Resultado />)} />
        <Route path="/historico" element={privada(<Historico />)} />
        <Route path="*" element={<NaoEncontrada />} />
      </Route>
    </Routes>
  );
}

// ==========================================
// 1. BASE DE DATOS SIMULADA
// ==========================================
const usuarios_db = {
    "23070526": { nombre: "Salvador (Admin)", carrera: "Ing. Sistemas", mesa_activa: null },
    "23070504": { nombre: "Maria Gonzalez", carrera: "Ing. Industrial", mesa_activa: null },
    "INV-01": { nombre: "Visitante", carrera: "Externa", mesa_activa: null }
};

const libros_db = {
    "LIB-01": { titulo: "Física Universitaria Vol 1", estado: "Disponible" },
    "LIB-02": { titulo: "Cálculo Integral", estado: "Disponible" },
    "LIB-03": { titulo: "Redes de Computadoras", estado: "Prestado a: Maria Gonzalez" },
    "LIB-04": { titulo: "Inteligencia Artificial", estado: "Disponible" }
};

const mesas_db = {
    "M1-PA": { desc: "Planta Baja - Biblioteca A", estado: "Disponible" },
    "M2-P1": { desc: "1er Piso - Biblioteca A", estado: "Disponible" },
    "M3-P2": { desc: "2do Piso - Biblioteca A", estado: "Disponible" },
    "CUB-1": { desc: "Cubículo 1 - Edificio B", estado: "Disponible" },
    "CUB-2": { desc: "Cubículo 2 - Edificio B", estado: "Disponible" }
};

const motivos_reserva = ["Proyecto en Equipo", "Lectura de Clase", "Estudio Individual", "Tutoría Académica"];

// ==========================================
// 2. ESTADO DEL SISTEMA GLOBALES
// ==========================================
let activity_log = [];
let usuarios_en_biblioteca = new Set();
let usuario_activo = null;

let ignoreScans = false;
let logoutTimer = null;

// ==========================================
// 3. ELEMENTOS DEL DOM
// ==========================================
const statusBanner = document.getElementById("status-banner");
const panelAcciones = document.getElementById("panel-acciones");
const ddLibros = document.getElementById("dd-libros");
const ddMesas = document.getElementById("dd-mesas");
const ddMotivos = document.getElementById("dd-motivos");
const tbodyInventario = document.querySelector("#tabla-inventario tbody");
const tbodyLog = document.querySelector("#tabla-log tbody");

// DOM Buttons
const btnEntrarSalir = document.getElementById("btn-entrar-salir");
const btnPrestar = document.getElementById("btn-prestar");
const btnReservar = document.getElementById("btn-reservar");
const btnCerrar = document.getElementById("btn-cerrar");

// ==========================================
// 4. LÓGICA DE NEGOCIO Y KIOSCO
// ==========================================

function formatTime() {
    const now = new Date();
    return now.toLocaleTimeString('es-ES', { hour12: false });
}

function actualizarUiKiosco() {
    // 1. Actualizar tabla de libros
    tbodyInventario.innerHTML = "";
    Object.entries(libros_db).forEach(([id, datos]) => {
        const isDisponible = datos.estado === "Disponible";
        const tr = document.createElement("tr");
        tr.innerHTML = `
            <td>${id}</td>
            <td>${datos.titulo}</td>
            <td class="${isDisponible ? 'text-success' : 'text-danger'}">${datos.estado}</td>
        `;
        tbodyInventario.appendChild(tr);
    });

    // 2. Actualizar tabla de logs
    tbodyLog.innerHTML = "";
    activity_log.forEach(log => {
        const tr = document.createElement("tr");
        let badgeClass = "badge-blue";
        if (log.tipo === "ENTRADA") badgeClass = "badge-green";
        else if (log.tipo === "SALIDA") badgeClass = "badge-orange";
        else if (log.tipo === "SEGURIDAD") badgeClass = "badge-red";
        else if (log.tipo === "RESERVA") badgeClass = "badge-purple";
        else if (log.tipo === "PRÉSTAMO") badgeClass = "badge-cyan";

        tr.innerHTML = `
            <td>${log.hora}</td>
            <td><span class="badge ${badgeClass}">${log.tipo}</span></td>
            <td>${log.detalle}</td>
        `;
        tbodyLog.appendChild(tr);
    });

    // 3. Refrescar listas desplegables
    if (usuario_activo) {
        // Libros
        ddLibros.innerHTML = '<option value="" disabled selected>1. Selecciona un libro disponible</option>';
        Object.entries(libros_db).forEach(([id, datos]) => {
            if (datos.estado === "Disponible") {
                const opt = document.createElement("option");
                opt.value = id;
                opt.textContent = datos.titulo;
                ddLibros.appendChild(opt);
            }
        });

        // Mesas
        ddMesas.innerHTML = '<option value="" disabled selected>1. Selecciona un espacio disponible</option>';
        Object.entries(mesas_db).forEach(([id, datos]) => {
            if (datos.estado === "Disponible") {
                const opt = document.createElement("option");
                opt.value = id;
                opt.textContent = datos.desc;
                ddMesas.appendChild(opt);
            }
        });
    }
}

function registrarLog(tipo, detalle) {
    activity_log.unshift({ hora: formatTime(), tipo, detalle });
    if (activity_log.length > 20) activity_log.pop();
    actualizarUiKiosco();
}

function actualizarStatusBanner(mensaje, tipoClase, duracionRevert = 0) {
    statusBanner.className = `status-banner banner-${tipoClase}`;
    statusBanner.innerHTML = mensaje;
}

function procesarAccesoKiosco(qr_data) {
    if (usuario_activo) return; // Si ya hay alguien activo, ignoramos escaneos

    if (usuarios_db.hasOwnProperty(qr_data)) {
        usuario_activo = qr_data;
        const nombre = usuarios_db[qr_data].nombre;
        const estandoDentro = usuarios_en_biblioteca.has(qr_data);
        const estadoAcceso = estandoDentro ? "DENTRO de instalaciones" : "FUERA de instalaciones";

        actualizarStatusBanner(`
            <h3>¡Hola ${nombre}!</h3>
            <p>(${estadoAcceso})</p>
            <p>Puedes realizar múltiples trámites. Al finalizar, presiona 'Terminar y Salir'.</p>
        `, "blue");

        // Motivos
        ddMotivos.innerHTML = '<option value="" disabled selected>2. ¿Para qué lo usarás?</option>';
        motivos_reserva.forEach(m => {
            const opt = document.createElement("option");
            opt.value = m;
            opt.textContent = m;
            ddMotivos.appendChild(opt);
        });

        panelAcciones.classList.remove("hidden");

        // Ignorar lecturas dobles de escáner sin pausar la cámara
        ignoreScans = true;

        actualizarUiKiosco();

        // Limpiamos posible timer
        if (logoutTimer) clearTimeout(logoutTimer);

    } else {
        actualizarStatusBanner(`<h3>ACCESO DENEGADO</h3><p>QR desconocido.</p>`, "red");
        registrarLog("SEGURIDAD", "Intento de acceso fallido");

        ignoreScans = true;
        if (logoutTimer) clearTimeout(logoutTimer);
        logoutTimer = setTimeout(cerrarSesionKiosco, 2000);
    }
}

function actionEntrarSalir() {
    if (!usuario_activo) return;
    const nombre = usuarios_db[usuario_activo].nombre;

    if (usuarios_en_biblioteca.has(usuario_activo)) {
        usuarios_en_biblioteca.delete(usuario_activo);
        registrarLog("SALIDA", `${nombre} marcó salida.`);
        actualizarStatusBanner(`<h3>Salida registrada</h3><p>¡Que tengas un excelente día, ${nombre}!</p>`, "orange");
    } else {
        usuarios_en_biblioteca.add(usuario_activo);
        registrarLog("ENTRADA", `${nombre} marcó entrada.`);
        actualizarStatusBanner(`<h3>Entrada registrada</h3><p>¡Bienvenido a la biblioteca!</p>`, "green");
    }

    if (logoutTimer) clearTimeout(logoutTimer);
    logoutTimer = setTimeout(cerrarSesionKiosco, 1500);
}

function actionPrestar() {
    const libroId = ddLibros.value;
    if (!libroId) {
        actualizarStatusBanner(`<h3>Error</h3><p>Selecciona un libro primero.</p>`, "red");
        return;
    }

    const nombre = usuarios_db[usuario_activo].nombre;
    libros_db[libroId].estado = `Prestado a: ${nombre}`;

    registrarLog("PRÉSTAMO", `${nombre} se llevó: ${libros_db[libroId].titulo}`);

    actualizarStatusBanner(`<h3>¡Éxito!</h3><p>Libro asignado con éxito a tu cuenta. Puedes hacer otro trámite o terminar.</p>`, "cyan");
    actualizarUiKiosco();
}

function actionReservar() {
    const mesaId = ddMesas.value;
    const motivo = ddMotivos.value;
    const nombre = usuarios_db[usuario_activo].nombre;

    // REGLA 1: Revisar si el alumno ya tiene mesa
    if (usuarios_db[usuario_activo].mesa_activa !== null) {
        actualizarStatusBanner(`<h3>LÍMITE ALCANZADO</h3><p>Ya tienes la mesa ${usuarios_db[usuario_activo].mesa_activa} reservada. Solo 1 por alumno.</p>`, "red");
        return;
    }

    // REGLA 2: Validar campos vacíos
    if (!mesaId || !motivo) {
        actualizarStatusBanner(`<h3>Error</h3><p>Selecciona el espacio y el motivo.</p>`, "red");
        return;
    }

    // APLICAR RESERVA
    const descMesa = mesas_db[mesaId].desc;
    mesas_db[mesaId].estado = `Ocupada por: ${nombre}`;
    usuarios_db[usuario_activo].mesa_activa = mesaId;

    registrarLog("RESERVA", `${nombre} apartó: ${descMesa}`);

    actualizarStatusBanner(`<h3>¡Reserva Exitosa!</h3><p>${descMesa} es tuya. ¿Deseas hacer algo más?</p>`, "purple");
    actualizarUiKiosco();
}

function cerrarSesionKiosco() {
    usuario_activo = null;
    panelAcciones.classList.add("hidden");
    ignoreScans = false;

    actualizarStatusBanner(`
        <h3>Kiosco de Auto-Servicio</h3>
        <p>Pase su credencial QR por la cámara para iniciar.</p>
    `, "default");

    actualizarUiKiosco();
}

// ==========================================
// 5. INICIALIZACIÓN
// ==========================================
function onScanSuccess(decodedText, decodedResult) {
    if (ignoreScans) return;
    console.log(`Code matched = ${decodedText}`);
    // Si ya estamos logueados, ignorar escaneos
    procesarAccesoKiosco(decodedText);
}

function onScanFailure(error) {
    // Ignorar errores de reconocimiento
}

document.addEventListener("DOMContentLoaded", () => {
    // Event Listeners
    btnEntrarSalir.addEventListener("click", actionEntrarSalir);
    btnPrestar.addEventListener("click", actionPrestar);
    btnReservar.addEventListener("click", actionReservar);
    btnCerrar.addEventListener("click", cerrarSesionKiosco);

    // Initial render
    actualizarUiKiosco();

    // Iniciar el escáner con facingMode forzará la solicitud de permisos al navegador.
    setTimeout(() => {
        const html5QrCode = new window.Html5Qrcode("reader");
        
        // Intentar primero con la cámara frontal ('user') que es más común en laptops y PC,
        // o si es un celular intentará obtener la cámara adecuada.
        html5QrCode.start(
            { facingMode: "user" },
            { fps: 10, qrbox: { width: 250, height: 250 } },
            onScanSuccess,
            onScanFailure
        ).catch(err => {
            console.warn("Fallo cámara user, intentando environment...", err);
            // Fallback a cámara trasera si la frontal falla
            html5QrCode.start(
                { facingMode: "environment" },
                { fps: 10, qrbox: { width: 250, height: 250 } },
                onScanSuccess,
                onScanFailure
            ).catch(err2 => {
                console.error("Error al iniciar cámara: ", err2);
                actualizarStatusBanner(`<h3>Error de Cámara</h3><p>Asegúrate de dar permisos de cámara en tu navegador.</p>`, "red");
            });
        });
    }, 500);
});

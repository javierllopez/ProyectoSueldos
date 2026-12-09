# Impuesto a las Ganancias — Legajo Fiscal 360° (`#it-pane-profile`)

**Ruta en App:** Barra superior → **Sueldos** → **Impuesto a las Ganancias** → **Legajo Fiscal 360°**

Concentra en una sola vista la situación fiscal individual de un colaborador para el período fiscal seleccionado: remuneraciones acumuladas propias, ingresos de otros empleadores (pluriempleo), cargas de familia computables y deducciones informadas vía SiRADIG F.572 Web.

![Vista de Ganancias Perfil Fiscal 360](/img/screens/ganancias-perfil-fiscal.png)

## Controles y Acciones

| Control / Botón | ID | Función |
| :--- | :--- | :--- |
| **Período Fiscal** (cabecera) | `#it-global-year-select` | Ejercicio fiscal anual consultado. |
| **Selector `Seleccionar Colaborador:`** | `#it-profile-employee-select` | Selecciona el legajo para auditar su perfil impositivo 360°. |
| ![Botón Ver Detalle](/img/buttons/it-profile-open-detail.png) **Ver Detalle** | `#btn-it-profile-open-detail` | Abre [`#modal-income-tax-profile-detail`](#modal-income-tax-profile-detail) con el legajo fiscal completo imprimible en PDF A4. |

## Bloque de Pluriempleo (`employee_other_incomes`)

Cuando un colaborador declara remuneraciones de otro empleador en su **F.572 Web** (SiRADIG), este panel permite visualizar mes a mes el bruto, los aportes y las retenciones informadas, e incluye el conmutador **`¿Aplicar tope de aportes Art. 9 Ley 24.241?`** (*opt-in* por legajo, PROP-11) para controlar si el sistema suma las remuneraciones externas al verificar el tope previsional unificado del trabajador.

---

## Modal Detalle Completo de Legajo Fiscal (`#modal-income-tax-profile-detail`) {#modal-income-tax-profile-detail}

Reúne en formato reporte todas las secciones fiscales del empleado en el ejercicio: identificación y CUIL, evolución mensual de remuneraciones, deducciones generales F.572 con sus topes, nómina de familiares deducidos con porcentaje (`50%`/`100%`) y otros empleos declarados.

- Dispone de botones ![Botón Imprimir PDF A4](/img/buttons/it-detail-pdf.png) **Imprimir PDF (A4)** (`#btn-it-profile-print-pdf`, `#btn-it-profile-print-pdf-footer`) y ![Botón Cerrar](/img/buttons/generic-close.png) **Cerrar**.

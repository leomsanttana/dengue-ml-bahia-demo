# Dengue ML — demonstração interativa

Abra **index.html** diretamente no navegador. Mantenha os quatro arquivos do frontend na mesma pasta. A demonstração funciona offline, inclusive sem instalar Python ou treinar o modelo.

O painel abre em Vitória da Conquista, na semana-alvo de 31/03/2024. Compare a incidência observada no pico com XGBoost e persistência. Use os filtros de município, ano e semana para explorar as três séries.

## Como ler os dados

- A semana de origem é a semana em que os dados estariam disponíveis. A semana-alvo começa 28 dias depois.
- As três séries são expressas em casos por 100 mil habitantes. O valor observado no alvo vem dos casos estimados pelo InfoDengue. A persistência usa a incidência da semana de origem como previsão para o alvo.
- A validação usa 3.660 previsões históricas para 15 municípios, com datas de origem de 02/01/2022 a 30/08/2026 e datas-alvo de 30/01/2022 a 27/09/2026.
- As métricas globais e por município consideram toda a validação. O filtro por ano muda a janela do gráfico.
- O modelo demonstrado é o XGBoost ampliado sem clima. O resultado global é próximo ao da persistência, e o modelo subestima alguns picos.

## Origem

O arquivo `data.js` reúne as saídas existentes do repositório em formato consumível diretamente pelo navegador.

- [Documentação do estudo](https://github.com/MateusJatoba/dengue-ML/blob/1ad84401d8893d37391094077745c36644fff31e/infodengue/README.md)
- [Previsões de validação](https://github.com/MateusJatoba/dengue-ML/blob/1ad84401d8893d37391094077745c36644fff31e/infodengue/data/processed/xgboost/previsoes_validacao_ampliado_sem_clima.csv)
- [Métricas globais](https://github.com/MateusJatoba/dengue-ML/blob/1ad84401d8893d37391094077745c36644fff31e/infodengue/data/processed/xgboost/metricas_ampliado_sem_clima.csv)
- [Métricas por município](https://github.com/MateusJatoba/dengue-ML/blob/1ad84401d8893d37391094077745c36644fff31e/infodengue/data/processed/xgboost/metricas_por_cidade_ampliado_sem_clima.csv)
- [Lista de municípios](https://github.com/MateusJatoba/dengue-ML/blob/1ad84401d8893d37391094077745c36644fff31e/infodengue/data/cidades.csv)

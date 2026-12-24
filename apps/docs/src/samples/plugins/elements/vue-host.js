import { createApp, h, onMounted, onUnmounted, render, shallowRef, useTemplateRef } from 'vue';

const Port = {
  props: ['node', 'type', 'position'],
  setup({ node, type, position }) {
    const element = useTemplateRef('element');
    let end;
    onMounted(() => (end = node.handle(element.value, { type, position })));
    onUnmounted(() => end());
  },
  template: '<div ref="element"></div>',
};

const Task = {
  components: { Port },
  props: ['node', 'id', 'data'],
  template: `<div class="task">
    <Port :node="node" type="target" position="left" />
    {{ data.title }}
    <Port :node="node" type="source" position="right" />
  </div>`,
};

const Editor = {
  setup() {
    // Not `ref()`: that wraps every node in a proxy, and the flow compares nodes.
    const nodes = shallowRef([
      { id: 'plan', type: 'task', position: { x: 0, y: 0 }, data: { title: 'Plan' } },
      { id: 'build', type: 'task', position: { x: 250, y: 100 }, data: { title: 'Build' } },
    ]);
    const edges = shallowRef([]);
    const nodeTypes = {
      task(element, node) {
        node.watch(({ id, data }) => render(h(Task, { node, id, data }), element));
        return () => render(null, element);
      },
    };
    const add = () => {
      const id = `task-${nodes.value.length}`;
      nodes.value = [...nodes.value, { id, type: 'task', position: { x: 0, y: 200 }, data: { title: id } }];
    };
    return { nodes, edges, nodeTypes, add, flow: useTemplateRef('flow') };
  },
  template: `
    <button @click="add">Add a task</button>
    <button @click="flow.instance.fitView()">Show all</button>
    <output>{{ nodes.length }} nodes, {{ edges.length }} edges, the first at {{ Math.round(nodes[0].position.x) }}</output>
    <wire-loom-element
      ref="flow"
      fit-view
      :nodes.prop="nodes"
      :edges.prop="edges"
      :nodeTypes.prop="nodeTypes"
      @nodesChange="nodes = $event.detail"
      @edgesChange="edges = $event.detail"
    ></wire-loom-element>`,
};

const app = createApp(Editor);
app.config.compilerOptions.isCustomElement = (tag) => tag === 'wire-loom-element';
app.mount('#app');

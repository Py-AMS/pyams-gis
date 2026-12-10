# All Rights Reserved.
#
# This software is subject to the provisions of the Zope Public License,
# Version 2.1 (ZPL).  A copy of the ZPL should accompany this distribution.
# THIS SOFTWARE IS PROVIDED "AS IS" AND ANY AND ALL EXPRESS OR IMPLIED
# WARRANTIES ARE DISCLAIMED, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
# WARRANTIES OF TITLE, MERCHANTABILITY, AGAINST INFRINGEMENT, AND FITNESS
# FOR A PARTICULAR PURPOSE.
#

__docformat__ = 'restructuredtext'

from zope.interface import Interface

from pyams_form.interfaces import IObjectFactory
from pyams_form.interfaces.form import IForm
from pyams_form.interfaces.widget import IObjectWidget
from pyams_gis.interfaces.configuration import IMapConfiguration
from pyams_gis.interfaces.utility import IMapManager
from pyams_gis.zmi.interfaces import IMapHeaderViewletManager
from pyams_layer.interfaces import IFormLayer
from pyams_utils.adapter import adapter_config
from pyams_utils.factory import get_interface_name, get_object_factory
from pyams_utils.interfaces.form import NO_VALUE_STRING
from pyams_utils.registry import query_utility
from pyams_viewlet.manager import WeightOrderedViewletManager, viewletmanager_config
from pyams_zmi.ui.widget import BaseWidgetUIConfiguration


@adapter_config(name=get_interface_name(IMapConfiguration),
                required=(Interface, IFormLayer, IForm, IObjectWidget),
                provides=IObjectFactory)
def map_configuration_factory(*args):
    """Map configuration object factory"""
    return get_object_factory(IMapConfiguration)


@viewletmanager_config(name='pyams_gis.map.header',
                       layer=IFormLayer, view=Interface,
                       provides=IMapHeaderViewletManager)
class MapHeaderViewletManager(WeightOrderedViewletManager):
    """Map header viewlet manager"""


#
# Geographic widgets UI configuration
#

def get_subwidget_value(widget, name):
    """Get value of an object sub-widget, as a string"""
    subwidget = widget.widgets.get(name)
    if subwidget is None:
        return ''
    value = subwidget.value
    if isinstance(value, (list, tuple, set)):
        value = next(iter(value), '')
    if (value is None) or (value == NO_VALUE_STRING):
        return ''
    return str(value)


class BaseGeoWidgetUIConfiguration(BaseWidgetUIConfiguration):
    """Base UI configuration of geographic object widgets

    The widget is rendered by a component of the MyAMS "@pyams/gis" extension as a fieldset,
    whose legend is the field label; the component submits the inputs of the object widget
    sub-widgets ("{name}.widgets.{coordinate}", "{name}.widgets.projection") and the
    "{name}-empty-marker" input.
    """

    coordinates = ()
    """Names of the coordinates sub-widgets"""

    def to_ui_config(self, **kwargs):
        result = super().to_ui_config(**kwargs)
        widget = self.context
        translate = self.request.localizer.translate
        names = tuple(self.coordinates) + ('projection',)
        # The component is rendered as a fieldset, whose legend is the field label
        legend = result.pop('label', None)
        result.update({
            'label_cols': None,
            'field_cols': 'col-12'
        })
        result['default_value'] = {
            name: get_subwidget_value(widget, name)
            for name in names
        }
        projections = []
        projection = widget.widgets.get('projection')
        if projection is not None:
            projections = [
                {
                    'value': item['value'],
                    'label': translate(item['content'])
                }
                for item in projection.items
                if item['value'] != NO_VALUE_STRING
            ]
        props = result.setdefault('props', {})
        labels = {}
        for name in names:
            subwidget = widget.widgets.get(name)
            if subwidget is not None:
                labels[name] = translate(subwidget.label)
        props.update({
            'legend': legend,
            'class_name': 'row mx-0 mb-2',
            'labels': labels,
            'projections': projections,
            'empty_marker': True
        })
        map_overlay = getattr(widget, 'map_overlay', None)
        if map_overlay:
            props['map_overlay'] = map_overlay
        manager = query_utility(IMapManager)
        configuration = IMapConfiguration(manager, None) if manager is not None else None
        if configuration is not None:
            props['map'] = configuration.get_configuration()
            self.update_map_props(props, configuration)
        return result

    def update_map_props(self, props, configuration):
        """Add widget specific map properties"""
